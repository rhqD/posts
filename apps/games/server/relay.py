"""Private room relay. Nothing here runs the simulation or reads home data."""
import asyncio
import base64
import hashlib
import zlib
from collections import Counter, deque
from itertools import islice
from array import array
from bisect import bisect_right
import json
from pathlib import Path
import os
import re
import secrets
from time import monotonic

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed
from websockets.extensions.permessage_deflate import ServerPerMessageDeflateFactory

from pressure import CGROUP, Pressure, Sampler

def read_civilizations():
    ids = json.loads(Path(__file__).with_name("civilizations.json").read_text(encoding="utf8"))
    if (not isinstance(ids, list) or not 1 <= len(ids) <= 64 or
            any(not isinstance(k, str) or not re.fullmatch(r"[a-z][a-z0-9]{1,31}", k) for k in ids) or
            len(set(ids)) != len(ids)):
        raise ValueError("Invalid civilizations.json")
    return tuple(ids)


CIVILIZATIONS = read_civilizations()
MAPS = ("grand", "highland", "forest", "islands")
OPS = set("orders attack escort stance retreat guard follow cancelNext tribute board build wall stop hold deposit unload rally formation "
          "cancel release toggleGate setAutoReseed startUpgrade cancelUpgrade startTopic study recruit "
          "undoTraining trade resign alliance".split())
ROOMS = {}
PRESSURE = Pressure()
REJECTIONS = Counter()
RETRY_SECONDS = 30
# Nginx allows 64 connections. Leave eight for reconnects and handshakes.
PLAYER_SLOTS = 32
VIEWER_SLOTS = 24
MAX_SEATS = 8
MAX_WATCHERS = 8
# A guard order can carry both a 200-unit selection and 200 target IDs.
MAX_MESSAGE_BYTES = 4096
CP_PERIOD = 300  # 30 simulation seconds
CP_LIMIT = 768 * 1024
CP_RAW_LIMIT = 12 * 1024 * 1024
GRACE = 120
# 10 bundles / second, exactly two 50ms simulation ticks per bundle.
PERIOD = .1
WATCH_DELAY = 2.0
WATCH_BATCH = 5
# Only the spectator transport and UI differ between these builds.
WATCH_BUILDS = frozenset({"9fb1af296cae7eaa", "e94a8a0b9f5e298b"})


def pack(msg):
    return json.dumps(msg, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def label(s, n):
    return " ".join(s.encode("utf-8", "replace").decode().split())[:n] if isinstance(s, str) else ""


def valid(c):
    if not isinstance(c, dict) or not isinstance(c.get("op"), str) or c["op"] not in OPS:  # closed command vocabulary
        return False
    if c["op"] == "tribute":
        return (c.keys() == {"op", "target", "key"} and type(c["target"]) is int
                and 0 <= c["target"] < MAX_SEATS and c["key"] in ("food", "wood", "gold", "stone"))
    if c["op"] == "alliance":
        return (c.keys() == {"op", "target", "key"} and type(c["target"]) is int
                and 0 <= c["target"] < MAX_SEATS
                and c["key"] in ("offer", "accept", "decline", "cancel", "break"))
    if c["op"] in ("guard", "follow"):
        targets = c.get("targets")
        if (not isinstance(targets, list) or not 1 <= len(targets) <= 200 or
                any(type(i) is not int or not 0 <= i < 10_000_000 for i in targets)):
            return False
    elif "targets" in c:
        return False
    if c.keys() - {"op", "targets", "ids", "p", "q", "key", "n", "target", "append"}:
        return False
    ids = c.get("ids", [])
    if not isinstance(ids, list) or len(ids) > 200:
        return False
    if any(type(i) is not int or not 0 <= i < 10_000_000 for i in ids+[c.get("target", 0)]):
        return False
    if not isinstance(c.get("key", ""), str) or len(c.get("key", "")) > 40:
        return False
    if not re.fullmatch(r"[A-Za-z0-9_-]*", c.get("key", "")):
        return False
    if type(c.get("append", False)) is not bool:
        return False
    n = c.get("n", 0)
    if type(n) not in (float, int) or not -4 <= n <= 4:
        return False
    for k in ("p", "q"):
        if k not in c:
            continue
        p = c[k]
        if not isinstance(p, dict) or p.keys() != {"x", "z"}:
            return False
        if any(type(x) not in (float, int) or not -400 <= x <= 400 for x in p.values()):
            return False
    return True


class SeatExpired(ValueError):
    def __init__(self, started):
        super().__init__("重连凭证已过期")
        self.started = started

    def packet(self):
        return dict(type="error", code="SEAT_EXPIRED", started=self.started, text=str(self))


class RulesetMismatch(ValueError):
    """No seat has been allocated. Clients may retry once with this exact ruleset."""
    def __init__(self, version):
        super().__init__("游戏版本不同，请所有玩家刷新页面后重新建房")
        self.required = version

    def packet(self):
        return dict(type="error", text=str(self), code="RULESET_MISMATCH", requiredVersion=self.required)


class Busy(ValueError):
    """A temporary rejection. Old clients can still display its text."""
    def __init__(self, reason, text):
        super().__init__(text)
        REJECTIONS[reason] += 1

    def packet(self, kind="error"):
        return dict(type=kind, text=str(self), code="SERVER_BUSY", retryAfterSeconds=RETRY_SECONDS)


def check_load(action):
    mode = PRESSURE.mode
    if mode == "reconnect_only" or (mode == "no_new_games" and action != "join"):
        if action == "start":
            raise Busy(mode, "服务器繁忙，房间已保留。请 30 秒后再开始对局。")
        raise Busy(mode, "联机服务器繁忙，请 30 秒后重试。你仍然可以体验单机模式。")


def capacity():
    people = [p for r in ROOMS.values() for p in r.seats if not p.bot]
    return dict(rooms=len(ROOMS), games=sum(r.started for r in ROOMS.values()),
                slots=len(people), connected=sum(bool(p.ws) for p in people),
                viewers=sum(len(r.watchers) for r in ROOMS.values()),
                historyBytes=sum(r.bytes for r in ROOMS.values()),
                checkpointBytes=sum(len(cp["data"]) for r in ROOMS.values() for cp in r.checkpoints),
                limits=dict(slots=PLAYER_SLOTS, viewers=VIEWER_SLOTS),
                pressure=PRESSURE.report(), rejected=dict(REJECTIONS))


def admit(hello):
    code = hello["code"]
    if hello["type"] == "watch":
        room = next((r for r in ROOMS.values() if r.watch_code == code), None)
        check_load("watch")
        if room and capacity()["viewers"] >= VIEWER_SLOTS:
            raise Busy("viewers", "观战人数已满，请 30 秒后重试。你仍然可以体验单机模式。")
    else:
        if not code and hello.get("token"):
            raise ValueError("重连凭证无效")
        # Room count is observational only. A valid token reclaims an
        # existing seat. Invalid tokens cannot allocate a seat in Room.join.
        if not hello.get("token"):
            check_load("join" if code else "create")
            if capacity()["slots"] >= PLAYER_SLOTS:
                raise Busy("players", "玩家席位暂满，请 30 秒后重试。你仍然可以体验单机模式。")
        room = ROOMS.get(code) if code else Room(hello["version"], series=hello.get("series") is True)
    if not room:
        raise ValueError("房间不存在或已结束")
    return room, room.join(hello)


class Peer:
    cp = False
    ws = None
    batched = False
    chat_id = 0

    def post(self, msg):
        if self.ws:
            # No awaits between indexing a command and publishing the bundle.
            # A slow reader must never stall everyone else.
            try:
                self.outbox.put_nowait(msg)
            except asyncio.QueueFull:
                self.ws.transport.abort()


class Seat(Peer):
    def __init__(self, name, team, bot=False):
        self.name, self.team, self.bot = name, team, bot
        self.civilization = CIVILIZATIONS[(team - 1) % len(CIVILIZATIONS)]
        self.key = secrets.token_urlsafe(24)
        self.ws = None
        self.ready = bot
        self.away = monotonic()
        self.disconnected = False
        self.resigned_at = None
        self.loaded = False
        self.can_rebuild = False
        self.pending = []

    @property
    def resigned(self):
        return self.resigned_at is not None

    def info(self, through=None):
        resigned = self.resigned and (through is None or self.resigned_at <= through)
        return dict(name=self.name, team=self.team, bot=self.bot, civilization=self.civilization, ready=self.ready,
                    online=self.bot or self.ws is not None, resigned=resigned)


def new_code(exclude=None):
    while True:
        code = ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(8))
        if code != exclude and all(code not in (room.code, room.watch_code) for room in ROOMS.values()):
            return code


class CheckpointUpload:
    """One bounded upload. Only the designated connection can contribute chunks."""
    def __init__(self, room, candidates):
        self.at = room.turn
        self.round = room.round
        self.peers = {p: p.ws for p in candidates}
        self.writer = candidates[0]
        self.proofs = {}
        self.buffer = bytearray()
        self.size = 0
        self.inflater = zlib.decompressobj(31)
        self.remaining = CP_RAW_LIMIT
        self.digest = hashlib.sha256()
        for p in candidates:
            p.post(dict(type="cpRequest", round=self.round, at=self.at, upload=p is self.writer))

    def receive(self, room, p, msg):
        if (not p.ws or p.ws is not self.peers.get(p) or msg.get("round") != self.round
                or msg.get("at") != self.at or room.turn - self.at > 150):
            return False
        if msg["type"] == "cpProof":
            proof, digest = msg.get("proof"), msg.get("digest")
            if (p in self.proofs or not isinstance(proof, str) or not re.fullmatch("[0-9a-f]{64}", proof)
                    or (p is self.writer and (not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest)))
                    or not msg.get("hash") or msg["hash"] != room.hashes.get(self.at, {}).get(room.seats.index(p))):
                return False
            self.proofs[p] = proof
            if p is self.writer:
                self.expected = digest
        elif msg["type"] == "cpPart":
            total, offset, body = msg.get("bytes"), msg.get("offset"), msg.get("data")
            if (p is not self.writer or p not in self.proofs or type(total) is not int
                    or not 0 < total <= CP_LIMIT or self.size not in (0, total)
                    or type(offset) is not int or offset != len(self.buffer) or offset >= total
                    or not isinstance(body, str) or len(body) > 3840):
                return False
            try:
                block = base64.b64decode(body, validate=True)
                if len(block) != min(2880, total - offset):
                    return False
                # Incremental validation: never materialize a full uncompressed world.
                raw = self.inflater.decompress(block, self.remaining + 1)
                self.remaining -= len(raw)
                if self.remaining < 0 or self.inflater.unused_data or self.inflater.unconsumed_tail:
                    room.upload = None
                    return False
                self.digest.update(raw)
            except (ValueError, zlib.error):
                room.upload = None
                return False
            self.buffer.extend(block)
            self.size = total
        else:
            return False
        if self.size and len(self.buffer) == self.size and len(self.proofs) == len(self.peers):
            room.upload = None
            digest = self.digest.hexdigest()
            if self.inflater.eof and digest == self.expected and len(set(self.proofs.values())) == 1:
                room.checkpoints.append(dict(at=self.at, round=self.round, digest=digest, proof=self.proofs[p],
                    hash=room.hashes[self.at][room.seats.index(p)], data=bytes(self.buffer)))
        return True


class Room:
    def __init__(self, version, series=False):
        self.code = new_code()
        self.watch_code = new_code(self.code)
        self.watchers = set()
        self.version = version
        self.map = MAPS[0]
        self.seats = []
        # Older clients cannot reset a match or use a shared random seed.
        self.series = series
        self.round = self.chat_id = 0
        self.seed = None
        self.chat = deque(maxlen=25)
        self.reset_game()
        ROOMS[self.code] = self

    def reset_game(self):
        self.return_at = None
        self.started = False
        self.first = self.changed = monotonic()
        self.turn = self.bytes = 0
        self.delayed = deque()
        self.visible = 0
        self.batch = []
        self.finished = False
        self.archive = []
        self.chunk_size = 0
        self.log = []
        self.log_turns = array('I')
        self.hashes = {}
        self.rebuilt_at = self.aborted_at = 0
        self.rebuild_until = 0
        self.rebuild_wait = set()
        self.rebuild_checks = {}
        self.checkpoints = deque(maxlen=2)
        self.upload = None
        self.fail = ""
        self.completed = set()
        for seat in self.seats:
            seat.resigned_at = None
            seat.ready = seat.bot
            seat.loaded = False
            seat.pending.clear()
            if not seat.ws:
                seat.away = self.changed
        # Previous public messages are now all visible in the lobby.
        self.chat = deque(((0, msg) for _, msg in self.chat), maxlen=25)

    def request_checkpoint(self):
        if self.upload and self.turn - self.upload.at > 150:
            self.upload = None
        if not self.series or not self.turn or self.turn % CP_PERIOD:
            return
        live = [p for p in self.seats if p.ws and not p.bot and not p.resigned and p.loaded and p.cp]
        if live:
            # Rotate the writer. A second client independently hashes the same
            # state but never uploads a second copy. A single human can play bots.
            i = (self.turn // CP_PERIOD - 1) % len(live)
            self.upload = CheckpointUpload(self, (live[i:] + live[:i])[:2])

    def checkpoint_for(self, hello, start, through):
        if not self.series or hello.get("cp") != 1 or hello.get("version") != self.version:
            return None
        if start and through - start < CP_PERIOD:
            return None
        before = hello.get("beforeCP")
        if type(before) is not int or hello.get("round") != self.round:
            before = through + 1
        # A warm connection already has a newer world. Never rewind it, and
        # never use a player turn beyond the delayed spectator release cutoff.
        for cp in reversed(self.checkpoints):
            if start < cp["at"] <= through and cp["at"] < before and cp["round"] == self.round:
                return {**cp, "data": base64.b64encode(cp["data"]).decode("ascii")}
        return None

    def cast(self, msg):
        for p in [*self.seats, *self.watchers]:
            p.post(msg)

    def through(self, peer):
        if peer not in self.watchers:
            return self.turn
        return self.visible - len(self.batch) if peer.batched else self.visible

    def info(self, peer):
        observer = peer in self.watchers
        cutoff = self.through(peer) if observer else None
        info = dict(type="room", code=self.watch_code if observer else self.code,
                    watching=observer, watchers=len(self.watchers), map=self.map,
                    started=self.started, seats=[p.info(cutoff) for p in self.seats])
        if self.series:
            info["round"] = self.round
            if self.started:
                info["seed"] = self.seed
                if not observer and self.rebuilt_at:
                    info["epoch"] = self.rebuilt_at
                    info["rebuilding"] = bool(self.rebuild_until)
            elif self.aborted_at:
                info["abortedAt"] = self.aborted_at
        if not observer and self.seats[0] is peer:
            info["watchCode"] = self.watch_code
        return info

    def announce(self, players_only=False):
        for i, seat in enumerate(self.seats):
            seat.post(dict(self.info(seat), you=i))
        if not players_only:
            for viewer in self.watchers:
                viewer.post(dict(self.info(viewer), you=-1))

    def send_chat(self, peer, flush=False):
        # Deliver public speech only when its turn is visible to this peer.
        cutoff = self.through(peer) if peer in self.watchers and not flush else None
        for at, msg in self.chat:
            if cutoff is not None and at > cutoff:
                break
            if msg["id"] > peer.chat_id:
                peer.post(msg)
                peer.chat_id = msg["id"]

    def publish(self, frame, batched, first):
        # A resignation also changes room metadata. Release it only after
        # the corresponding turn has been queued for this group.
        update = any(p.resigned and first <= p.resigned_at <= self.visible for p in self.seats)
        for viewer in self.watchers:
            if viewer.batched == batched:
                viewer.post(frame)
                if viewer.chat_id < self.chat_id:
                    self.send_chat(viewer)
                if update:
                    viewer.post(dict(self.info(viewer), you=-1))

    def flush_batch(self):
        if not self.batch:
            return
        first = self.visible - len(self.batch) + 1
        batch, self.batch = self.batch, []
        if any(v.batched for v in self.watchers):
            # [firstTurn, actions, actions, ...] preserves empty turns too.
            rows = (frame[frame.index(b",")+1:-1] for frame in batch)
            packet = b"[" + str(first).encode() + b"," + b",".join(rows) + b"]"
            self.publish(packet, True, first)

    def release_watch(self, now):
        # Advance both replay cutoffs even with zero spectators. A late
        # join must never see an unreleased turn or receive it twice.
        while self.delayed and self.delayed[0][0] <= now:
            _, self.visible, frame = self.delayed.popleft()
            self.batch.append(frame)
            if self.watchers:
                self.publish(frame, False, self.visible)
            if len(self.batch) == WATCH_BATCH:
                self.flush_batch()

    def retire(self, reason=""):
        ROOMS.pop(self.code, None)
        self.delayed.clear()
        self.batch.clear()
        self.archive.clear()
        self.checkpoints.clear()
        self.upload = None
        self.log.clear()
        self.log_turns = array('I')
        # Return network slots on the result screen, even if the tab stays open.
        self.cast(dict(type="retired", text=reason))

    def update(self, reset=False):
        self.changed = monotonic()
        if reset:
            for p in self.seats:
                p.ready = p.bot
        self.announce()

    def stop(self, error):
        self.fail = error
        self.cast(dict(type="error", text=error))

    def abort_round(self, at):
        # A failed verification is never a victory. Keep invitations and teams.
        self.reset_game()
        self.aborted_at = at
        self.announce()

    def divergence(self, at):
        print(f"desync version={self.version} map={self.map} round={self.round} "
              f"turn={at} head={self.turn} checks={self.hashes[at]}", flush=True)
        if not self.series:
            self.stop(f"第 {at*2} 步出现不同结果，对局已停止。请所有人刷新后重新建房")
            return
        live = {i for i, s in enumerate(self.seats) if s.ws and not s.bot}
        if self.rebuilt_at or any(not self.seats[i].can_rebuild for i in live):
            self.abort_round(at)
            return
        # Freeze the log. All clients replay the same seed and inputs once,
        # independently of any peer-supplied snapshot or majority vote.
        self.rebuilt_at = self.turn
        self.rebuild_until = monotonic() + GRACE
        self.rebuild_wait = live
        self.completed.clear()
        self.checkpoints.clear()
        self.upload = None
        self.hashes.clear()
        for s in self.seats:
            s.loaded = False
        self.announce(players_only=True)

    def join(self, hello):
        if self.fail:
            raise ValueError(self.fail)
        version = hello.get("version")
        if version != self.version and not (self.version in WATCH_BUILDS and version in WATCH_BUILDS):
            raise RulesetMismatch(self.version)
        if hello.get("type") == "watch":
            if hello.get("code") != self.watch_code or hello.get("token"):
                raise ValueError("观战码无效")
            if len(self.watchers) >= MAX_WATCHERS:
                raise Busy("roomViewers", "观战人数已满")
            viewer = Peer()
            viewer.batched = hello.get("batch") is True
            self.watchers.add(viewer)
            return viewer
        key = hello.get("token")
        if key:
            for p in self.seats:
                if not p.bot and p.key == key:
                    if p.ws:
                        asyncio.create_task(p.ws.close(4001, "replaced"))
                    return p
            raise SeatExpired(self.started)
        if self.started:
            raise ValueError("对局已开始，请用原浏览器重回房间")
        if len(self.seats) >= MAX_SEATS:
            raise Busy("roomPlayers", "房间已满")
        name = label(hello.get("name"), 12) or "领主"
        # A fresh process cannot prove ownership of a disconnected seat.
        # Keep the grace period for its real token and do not allocate a ghost.
        if any(not p.bot and p.disconnected and p.ws is None and p.name == name for p in self.seats):
            raise ValueError("大厅仍保留同名离线席位，请用原连接重连，或等席位释放后再加入")
        p = Seat(name, self.next_team())
        if hello.get("civilization") in CIVILIZATIONS:
            p.civilization = hello["civilization"]
        self.seats.append(p)
        self.update()
        return p

    def next_team(self):
        return next((t for t in range(1, 9) if all(s.team != t for s in self.seats)), 1)

    def receive(self, p, msg):
        if p not in self.seats:
            return  # spectators never participate in room control, checks or commands
        typ = msg.get("type")
        i = self.seats.index(p)
        if self.fail or self.finished:
            return
        if self.series and msg.get("round") != self.round:
            return  # A command that crossed a round boundary cannot affect a new game.
        if typ == "say":
            # Private messages are ephemeral. Never put them into the public
            # catch-up buffer, even if a lobby seat later changes teams.
            private = msg.get("team", False)
            if type(private) is not bool:
                return
            point = msg.get("ping")
            if point is not None and (not self.started or not private or not isinstance(point, dict)
                                      or set(point) != {"x", "z"} or any(type(n) is not int or abs(n) > 368 for n in point.values())):
                return
            text = label(msg.get("text"), 100)
            if text:
                packet = dict(type="say", who=i, text=text)
                if private:
                    self.chat_id += 1
                    packet.update(team=True, id=self.chat_id, name=p.name)
                    if point is not None:
                        packet["ping"] = point
                    for seat in self.seats:
                        if seat.team == p.team:
                            seat.post(packet)
                    return
                if self.series:
                    self.chat_id += 1
                    packet.update(id=self.chat_id, name=p.name)
                    self.chat.append((self.turn+1 if self.started else 0, packet))
                    if not self.started:
                        for viewer in self.watchers:
                            self.send_chat(viewer)
                for seat in self.seats:
                    seat.post(packet)
            return
        if self.started:
            if self.rebuild_until:
                value = msg.get("hash")
                if (typ == "loaded" and msg.get("epoch") == self.turn and isinstance(value, str)
                        and re.fullmatch("[0-9a-f]{1,8}", value)):
                    self.rebuild_checks[i] = value
                    if len(set(self.rebuild_checks.values())) > 1:
                        self.abort_round(self.turn)
                        return
                    p.loaded = True
                    if msg.get("ended") is True:
                        self.completed.add(i)
                    if self.rebuild_wait <= self.rebuild_checks.keys():
                        self.rebuild_until = 0
                        self.announce(players_only=True)
                return
            if typ == "loaded":
                p.loaded = True
            elif typ == "cmd" and p.loaded and not p.resigned:
                c = msg.get("c")
                if valid(c) and len(p.pending) < 6:
                    if c["op"] == "alliance":
                        j = c["target"]
                        if (j >= len(self.seats) or self.seats[j].bot or self.seats[j].resigned
                                or self.seats[j].team == p.team):
                            return
                    p.pending.append(c)
                    if c["op"] == "resign":
                        p.resigned_at = self.turn + 1
                        self.announce(players_only=True)
            elif typ == "ended":
                self.completed.add(i)
            elif typ == "check":
                t, value = msg.get("at"), msg.get("hash")
                if (type(t) is int and self.rebuilt_at < t <= self.turn and t % 50 == 0
                        and isinstance(value, str) and re.fullmatch("[0-9a-f]{1,8}", value)):
                    checks = self.hashes.setdefault(t, {})
                    checks.setdefault(i, value)
                    if len(set(checks.values())) > 1:
                        self.divergence(t)
            return
        if typ == "civilization":
            n, choice = msg.get("seat", i), msg.get("civilization")
            if type(n) is not int or not 0 <= n < len(self.seats) or choice not in CIVILIZATIONS:
                return
            target = self.seats[n]
            if (n == i or (i == 0 and target.bot)) and target.civilization != choice:
                target.civilization = choice
                target.ready = target.bot
                self.update()
            return
        if typ == "team":
            n, team = msg.get("seat", i), msg.get("team")
            if (type(n) is int and 0 <= n < len(self.seats) and (i == 0 or i == n)
                    and type(team) is int and 1 <= team <= 8 and self.seats[n].team != team):
                target = self.seats[n]
                target.team = team
                target.ready = target.bot
                self.update()
            return
        if typ == "ready":
            p.ready = not p.ready
            self.announce()
            return
        if i != 0:
            return
        if typ == "bot" and len(self.seats) < MAX_SEATS:
            self.seats.append(Seat("电脑 " + str(len(self.seats)+1), self.next_team(), True))
        elif typ == "map" and msg.get("map") in MAPS and msg["map"] != self.map:
            self.map = msg["map"]
            self.update(reset=True)
            return
        elif typ == "remove":
            n = msg.get("seat")
            if type(n) is not int or not 0 < n < len(self.seats):
                return
            seat = self.seats.pop(n)
            if seat.ws:
                asyncio.create_task(seat.ws.close(4003, "removed"))
        elif typ == "start":
            if len(set(s.team for s in self.seats)) < 2:
                p.post(dict(type="hint", text="请安排至少两个队伍"))
                return
            if not all(s.bot or (s.ws and (s.ready or s is p)) for s in self.seats):
                p.post(dict(type="hint", text="请等所有真人玩家准备就绪"))
                return
            try:
                check_load("start")
            except Busy as reason:
                # Keep the host, guests, readiness and invitation intact.
                p.post(reason.packet("hint"))
                return
            if self.series:
                self.round += 1
                seed = secrets.randbits(32)
                while seed == self.seed:
                    seed = secrets.randbits(32)
                self.seed = seed
            self.aborted_at = 0
            self.started = True
            self.first = monotonic()
            self.announce()
            return
        else:
            return
        self.update()

    def finish(self, now):
        self.finished = True
        if self.watchers and self.delayed:
            return
        self.flush_batch()
        if not self.series:
            self.retire()
        elif self.return_at is None:
            for viewer in self.watchers:
                self.send_chat(viewer, flush=True)
            # Allow players and delayed spectators to see the result first.
            self.return_at = now + 5
        elif now >= self.return_at:
            self.reset_game()
            self.announce()

    def advance(self, now):
        self.release_watch(now)
        if self.finished:
            self.finish(now)
            return
        humans = [p for p in self.seats if not p.bot]
        live = [p for p in humans if p.ws]
        if not live and all(now-p.away > GRACE for p in humans):
            self.retire("玩家已全部离开")
            return
        if self.fail:
            self.retire(self.fail)
            return
        if not self.started:
            missing = [p for p in humans if not p.ws and now-p.away > 25]
            if missing:
                self.seats = [p for p in self.seats if p not in missing]
                if live and self.seats[0].bot:
                    self.seats.remove(live[0])
                    self.seats.insert(0, live[0])
                self.update()
            if now-self.changed > 1800:
                self.stop("房间等待超时")
            return
        if self.rebuild_until:
            if now >= self.rebuild_until:
                self.abort_round(self.turn)
            return
        if not live:
            return
        if self.completed and all(self.seats.index(p) in self.completed or
               (not p.ws and (self.series or now-p.away > GRACE)) for p in humans):
            self.finish(now)
            return
        if not self.turn and now-self.first < 45 and not all(p.loaded and p.ws for p in humans):
            return
        if self.turn >= 108000 or self.bytes > 5_000_000:
            self.stop("本局到达时长或指令记录上限")
            return
        actions = []
        for i, p in enumerate(self.seats):
            if not p.bot and not p.ws and not p.resigned and now-p.away > GRACE:
                p.resigned_at = self.turn + 1
                p.pending.append(dict(op="resign"))
                self.announce(players_only=True)
            actions.extend([i, c] for c in p.pending)
            p.pending.clear()
        self.turn += 1
        self.request_checkpoint()
        # Send and retain a single immutable UTF-8 payload. Decoded dicts
        # and Python integers for every unit ID multiply long-game RAM use.
        frame = pack([self.turn, actions]).encode()
        if actions:
            self.bytes += len(frame) + 64
            self.log.append(frame)
            self.log_turns.append(self.turn)
            # Many small rooms can accumulate long histories simultaneously.
            # Keep the active tail cheap and compress older immutable frames.
            self.chunk_size += len(frame)
            if self.chunk_size >= 32 * 1024:
                self.archive.append((self.turn, zlib.compress(b"\n".join(self.log), 1)))
                self.chunk_size = 0
                self.log = []
                self.log_turns = array('I')
        for p in self.seats:
            p.post(frame)
        self.delayed.append((now + WATCH_DELAY, self.turn, frame))

    def replay(self, after, through=None):
        if through is None:
            through = self.turn
        # Freeze both parts before the handshake yields. Inflate just one
        # block at a time. The first number in each encoded array is its turn.
        blocks = [data for last, data in self.archive if last > after]
        tail = self.log[bisect_right(self.log_turns, after):bisect_right(self.log_turns, through)]

        def frames():
            for data in blocks:
                for frame in zlib.decompress(data).splitlines():
                    turn = int(frame[1:frame.index(b",")])
                    if turn > through:
                        return
                    if turn > after:
                        yield frame
            yield from tail
        return frames()


async def sender(ws, queue, prefix=None):
    try:
        while True:
            if prefix is not None and queue.empty():
                rows = list(islice(prefix, 32))
                if rows:
                    await ws.send(b'{"type":"history","rows":[' + b','.join(rows) + b']}', text=True)
                    await asyncio.sleep(0)
                else:
                    prefix = None
                    await ws.send('{"type":"historyEnd"}')
                continue
            msg = await queue.get()
            if isinstance(msg, bytes):
                await ws.send(msg, text=True)
                continue
            await ws.send(pack(msg))
            if isinstance(msg, dict) and msg.get("type") == "retired":
                await ws.close()
                return
    except ConnectionClosed:
        pass


async def client(ws):
    room = seat = writer = None
    try:
        if ws.request.path != "/play":
            return
        hello = json.loads(await asyncio.wait_for(ws.recv(), 10))
        if not isinstance(hello, dict) or hello.get("type") not in ("join", "watch"):
            return
        code = hello.get("code")
        if (not isinstance(code, str) or not isinstance(hello.get("version"), str)
                or not re.fullmatch("[a-f0-9]{16}", hello["version"])):
            raise ValueError("游戏版本无效")
        observer = hello["type"] == "watch"
        room, seat = admit(hello)
        seat.ws = ws
        if not observer:
            seat.disconnected = False
            seat.can_rebuild = hello.get("rebuild") == 1
        seat.cp = hello.get("cp") == 1 and room.version == hello["version"]
        seat.outbox = asyncio.Queue(160)
        through = room.through(seat)
        start = hello.get("after", 0)
        if room.series and (hello.get("round") != room.round or
                            (not observer and hello.get("epoch", 0) != room.rebuilt_at)):
            start = 0
        if type(start) is not int or not 0 <= start <= through:
            start = 0
        # Freeze the replay boundary before yielding. Live bundles are queued
        # behind this handshake. Empty turns are regenerated by the client.
        head = dict(type="welcome", you=-1 if observer else room.seats.index(seat),
                    state=room.info(seat), through=through)
        if not observer:
            head["token"] = seat.key
        else:
            head.update(watchDelayMs=int(WATCH_DELAY * 1000), watchBatch=WATCH_BATCH if seat.batched else 1)
        cp = room.checkpoint_for(hello, start, through)
        if cp and hello.get("mounted") is True:
            # A WebGL scene retains entity references. Re-enter with the
            # same seat before replacing it, without transferring the CP twice.
            head["reloadCP"] = True
            start = through  # no old replay on the connection being replaced
            cp = None
        if cp:
            head["checkpoint"] = cp
            start = cp["at"]
        replay = room.replay(start, through)
        # The browser can still save an entire local replay. Send its cold
        # history only AFTER caught; it is never executed during initial sync.
        prefix = None
        if hello.get("archive") is True and seat.cp and not head.get("reloadCP"):
            end = start if cp else hello.get("missingPrefix", 0)
            if type(end) is int and 0 < end <= start:
                prefix = room.replay(0, end)
        room.announce()
        if room.series:
            seen = hello.get("chatAfter", 0)
            seat.chat_id = seen if type(seen) is int and 0 <= seen <= room.chat_id else 0
            room.send_chat(seat, flush=room.return_at is not None)
        await ws.send(pack(head))
        del head, cp
        while rows := list(islice(replay, 32)):
            batch = b'{"type":"replay","rows":[' + b','.join(rows) + b']}'
            await ws.send(batch, text=True)
            await asyncio.sleep(0)
        await ws.send(pack(dict(type="caught")))
        writer = asyncio.create_task(sender(ws, seat.outbox, prefix))
        budget, last = 24, monotonic()
        async for raw in ws:
            if seat.ws is not ws or observer or seat not in room.seats:
                return
            msg = json.loads(raw)
            if (room.upload and not room.finished and not room.fail and isinstance(msg, dict)
                    and msg.get("type") == "cpPart" and room.upload.receive(room, seat, msg)):
                # Strictly sequenced 4 KiB chunks have a separate per-checkpoint budget.
                continue
            now = monotonic()
            budget, last = min(24, budget+(now-last)*12)-1, now
            if budget < 0:
                await ws.close(4008, "rate")
                return
            if isinstance(msg, dict):
                if msg.get("type") == "cpProof" and room.upload:
                    room.upload.receive(room, seat, msg)
                else:
                    room.receive(seat, msg)
    except (ConnectionClosed, TimeoutError, asyncio.TimeoutError, RecursionError):
        pass
    except ValueError as reason:
        if not seat:
            try:
                if isinstance(reason, (Busy, RulesetMismatch, SeatExpired)):
                    await ws.send(pack(reason.packet()))
                else:
                    await ws.send(pack(dict(type="error", text=str(reason) if type(reason) is ValueError else "无效请求")))
            except ConnectionClosed:
                pass
    finally:
        if writer:
            writer.cancel()
        if seat and seat in room.watchers:
            room.watchers.remove(seat)
            if room.code in ROOMS:
                room.announce()
        elif seat and seat.ws is ws and seat in room.seats:
            seat.ws = None
            seat.away = monotonic()
            seat.disconnected = True
            if not room.started:
                seat.ready = False
            room.announce()


def health(connection, request):
    if request.path == "/capacity":
        # Loopback only. Nginx exposes /play and /healthz, never /capacity.
        return connection.respond(200, pack(capacity())+"\n")
    if request.path == "/healthz":
        return connection.respond(200, "ready\n")
    if request.path != "/play":
        return connection.respond(404, "Not found\n")


async def main():
    origin = os.environ.get("ORIGIN", "https://games.renhanquan.com")
    port = int(os.environ.get("PORT", "8791"))
    async with serve(client, "127.0.0.1", port, origins=[origin], process_request=health, max_size=MAX_MESSAGE_BYTES,
                     max_queue=12, compression=None, ping_interval=15, ping_timeout=20, close_timeout=2,
                     extensions=[ServerPerMessageDeflateFactory(
                         server_max_window_bits=11, compress_settings={"memLevel": 4, "level": 1})]):
        print("River Crown listening", port, flush=True)
        # Read local counters once per second, never on the connection path.
        sampler = Sampler() if CGROUP.is_dir() else None
        if sampler:
            sampler.sample(0)
        last_sample = deadline = monotonic()
        while True:
            deadline = max(deadline+PERIOD, monotonic())
            await asyncio.sleep(deadline-monotonic())
            now = monotonic()
            if sampler and now-last_sample >= 1:
                elapsed = now-last_sample
                PRESSURE.update(elapsed, sampler.sample(elapsed))
                last_sample = now
            for room in list(ROOMS.values()):
                room.advance(monotonic())


if __name__ == "__main__":
    asyncio.run(main())
