"""Private room relay. Nothing here runs the simulation or reads home data."""
import asyncio
import json
import os
import re
import secrets
from time import monotonic

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

MAPS = ("grand", "highland", "forest", "islands")
OPS = set("orders attack escort board build wall stop hold deposit unload rally formation "
          "cancel release toggleGate startUpgrade cancelUpgrade startTopic study recruit "
          "undoTraining trade resign".split())
ROOMS = {}
MAX_SEATS = 8
GRACE = 120
# 10 bundles / second, exactly two 50ms simulation ticks per bundle.
PERIOD = .1


def pack(msg):
    return json.dumps(msg, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def label(s, n):
    return " ".join(s.encode("utf-8", "replace").decode().split())[:n] if isinstance(s, str) else ""


def valid(c):
    if not isinstance(c, dict) or not isinstance(c.get("op"), str) or c["op"] not in OPS:  # closed command vocabulary
        return False
    if c.keys() - {"op", "ids", "p", "q", "key", "n", "target", "append"}:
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


class Seat:
    def __init__(self, name, team, bot=False):
        self.name, self.team, self.bot = name, team, bot
        self.key = secrets.token_urlsafe(24)
        self.ws = None
        self.ready = bot
        self.away = monotonic()
        self.resigned = False
        self.loaded = False
        self.pending = []

    def info(self):
        return dict(name=self.name, team=self.team, bot=self.bot, ready=self.ready,
                    online=self.bot or self.ws is not None, resigned=self.resigned)

    def post(self, msg):
        if self.ws:
            # asyncio callbacks run serially; no awaits between indexing a command
            # and publishing the bundle. Never stall everyone on a slow reader.
            try:
                self.outbox.put_nowait(msg)
            except asyncio.QueueFull:
                self.ws.transport.abort()


class Room:
    def __init__(self, version):
        while True:
            self.code = ''.join(secrets.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(8))
            if self.code not in ROOMS:
                break
        self.version = version
        self.map = MAPS[0]
        self.seats = []
        self.started = False
        self.first = self.changed = monotonic()
        self.turn = self.bytes = 0
        self.log = []
        self.hashes = {}
        self.fail = ""
        self.completed = set()
        ROOMS[self.code] = self

    def cast(self, msg):
        for p in self.seats:
            p.post(msg)

    def info(self):
        return dict(type="room", code=self.code, map=self.map, started=self.started,
                    seats=[p.info() for p in self.seats])

    def announce(self):
        info = self.info()
        for i, seat in enumerate(self.seats):
            seat.post(dict(info, you=i))

    def update(self):
        self.changed = monotonic()
        for p in self.seats:
            if not p.bot:
                p.ready = False
        self.announce()

    def stop(self, error):
        self.fail = error
        self.cast(dict(type="error", text=error))

    def join(self, hello):
        if self.fail:
            raise ValueError(self.fail)
        if self.version != hello.get("version"):
            raise ValueError("游戏版本不同，请所有玩家刷新页面后重新建房")
        key = hello.get("token")
        if key:
            for p in self.seats:
                if not p.bot and p.key == key:
                    if p.ws:
                        asyncio.create_task(p.ws.close(4001, "replaced"))
                    return p
            raise ValueError("重连凭证已过期")
        if self.started:
            raise ValueError("对局已开始，须从原标签页重连")
        if len(self.seats) >= MAX_SEATS:
            raise ValueError("房间已满")
        p = Seat(label(hello.get("name"), 12) or "领主", self.next_team())
        self.seats.append(p)
        self.update()
        return p

    def next_team(self):
        return next((t for t in range(1, 9) if all(s.team != t for s in self.seats)), 1)

    def receive(self, p, msg):
        typ = msg.get("type")
        i = self.seats.index(p)
        if self.fail:
            return
        if typ == "say":
            text = label(msg.get("text"), 100)
            if text:
                self.cast(dict(type="say", who=i, text=text))
            return
        if self.started:
            if typ == "loaded":
                p.loaded = True
            elif typ == "cmd" and p.loaded and not p.resigned:
                c = msg.get("c")
                if valid(c) and len(p.pending) < 6:
                    p.pending.append(c)
                    if c["op"] == "resign":
                        p.resigned = True
                        self.announce()
            elif typ == "ended":
                self.completed.add(i)
            elif typ == "check":
                t, value = msg.get("at"), msg.get("hash")
                if (type(t) is int and 0 < t <= self.turn and t % 50 == 0
                        and isinstance(value, str) and re.fullmatch("[0-9a-f]{1,8}", value)):
                    checks = self.hashes.setdefault(t, {})
                    checks.setdefault(i, value)
                    if len(set(checks.values())) > 1:
                        self.stop(f"第 {t*2} 步出现不同结果，对局已停止。请所有人刷新后重新建房")
            return
        if typ == "ready":
            p.ready = not p.ready
            self.announce()
            return
        if i != 0:
            return
        if typ == "bot" and len(self.seats) < MAX_SEATS:
            self.seats.append(Seat("电脑 " + str(len(self.seats)+1), self.next_team(), True))
        elif typ == "map" and msg.get("map") in MAPS:
            self.map = msg["map"]
        elif typ in ("team", "remove"):
            n = msg.get("seat")
            if type(n) is not int or not 0 <= n < len(self.seats):
                return
            if typ == "team" and type(msg.get("team")) is int and 1 <= msg["team"] <= 8:
                self.seats[n].team = msg["team"]
            elif typ == "remove" and n > 0:
                seat = self.seats.pop(n)
                if seat.ws:
                    asyncio.create_task(seat.ws.close(4003, "removed"))
            else:
                return
        elif typ == "start":
            if len(set(s.team for s in self.seats)) < 2:
                p.post(dict(type="hint", text="请安排至少两个队伍"))
                return
            if not all(s.bot or (s.ws and (s.ready or s is p)) for s in self.seats):
                p.post(dict(type="hint", text="请等所有真人玩家准备就绪"))
                return
            self.started = True
            self.first = monotonic()
            self.announce()
            return
        else:
            return
        self.update()

    def advance(self, now):
        humans = [p for p in self.seats if not p.bot]
        live = [p for p in humans if p.ws]
        if not live and all(now-p.away > GRACE for p in humans):
            ROOMS.pop(self.code, None)
            return
        if self.fail:
            ROOMS.pop(self.code, None)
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
        if not live:
            return
        if all(self.seats.index(p) in self.completed for p in humans):
            ROOMS.pop(self.code, None)
            return
        if not self.turn and now-self.first < 45 and not all(p.loaded and p.ws for p in humans):
            return
        if self.turn >= 108000 or self.bytes > 5_000_000:
            self.stop("本局到达时长或指令记录上限")
            return
        actions = []
        for i, p in enumerate(self.seats):
            if not p.bot and not p.ws and not p.resigned and now-p.away > GRACE:
                p.resigned = True
                p.pending.append(dict(op="resign"))
                self.announce()
            actions.extend([i, c] for c in p.pending)
            p.pending.clear()
        self.turn += 1
        if actions:
            packet = [self.turn, actions]
            self.bytes += len(pack(packet).encode()) + 64
            self.log.append(packet)
        self.cast([self.turn, actions])


async def sender(ws, queue):
    try:
        while True:
            await ws.send(pack(await queue.get()))
    except ConnectionClosed:
        pass


async def client(ws):
    room = seat = writer = None
    try:
        if ws.request.path != "/play":
            return
        hello = json.loads(await asyncio.wait_for(ws.recv(), 10))
        if not isinstance(hello, dict) or hello.get("type") != "join":
            return
        code = hello.get("code")
        if not isinstance(code, str) or not re.fullmatch('[a-f0-9]{16}', str(hello.get("version"))):
            raise ValueError("游戏版本无效")
        if not code and bool(hello.get("token")):
            raise ValueError("重连凭证无效")
        if not code and len(ROOMS) >= 4:
            raise ValueError("房间暂满，请稍后再试")
        room = ROOMS.get(code) if code else Room(hello["version"])
        if not room:
            raise ValueError("房间不存在或已结束")
        seat = room.join(hello)
        seat.ws = ws
        seat.outbox = asyncio.Queue(160)
        start = hello.get("after", 0)
        if type(start) is not int or not 0 <= start <= room.turn:
            start = 0
        # Freeze the replay boundary before yielding. Live bundles are queued
        # behind this handshake. Empty turns are regenerated by the client.
        head = dict(type="welcome", token=seat.key, you=room.seats.index(seat),
                    state=room.info(), through=room.turn)
        replay = [row for row in room.log if row[0] > start]
        room.announce()
        await ws.send(pack(head))
        for n in range(0, len(replay), 32):
            await ws.send(pack(dict(type="replay", rows=replay[n:n+32])))
        await ws.send(pack(dict(type="caught")))
        writer = asyncio.create_task(sender(ws, seat.outbox))
        budget, last = 24, monotonic()
        async for raw in ws:
            if seat.ws is not ws or seat not in room.seats:
                return
            now = monotonic()
            budget, last = min(24, budget+(now-last)*12)-1, now
            if budget < 0:
                await ws.close(4008, "rate")
                return
            msg = json.loads(raw)
            if isinstance(msg, dict):
                room.receive(seat, msg)
    except (ConnectionClosed, TimeoutError, asyncio.TimeoutError, RecursionError):
        pass
    except ValueError as reason:
        if not seat:
            try:
                await ws.send(pack(dict(type="error", text=str(reason) if type(reason) is ValueError else "无效请求")))
            except ConnectionClosed:
                pass
    finally:
        if writer:
            writer.cancel()
        if seat and seat.ws is ws and seat in room.seats:
            seat.ws = None
            seat.away = monotonic()
            if not room.started:
                seat.ready = False
            room.announce()


def health(connection, request):
    if request.path == "/healthz":
        return connection.respond(200, "ready\n")
    if request.path != "/play":
        return connection.respond(404, "Not found\n")


async def main():
    origin = os.environ.get("ORIGIN", "https://games.renhanquan.com")
    port = int(os.environ.get("PORT", "8791"))
    async with serve(client, "127.0.0.1", port, origins=[origin], process_request=health, max_size=3072,
                     max_queue=12, compression=None, ping_interval=15, ping_timeout=20, close_timeout=2):
        print("River Crown listening", port, flush=True)
        deadline = monotonic()
        while True:
            deadline = max(deadline+PERIOD, monotonic())
            await asyncio.sleep(deadline-monotonic())
            for room in list(ROOMS.values()):
                room.advance(monotonic())


if __name__ == "__main__":
    asyncio.run(main())
