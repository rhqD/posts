import asyncio
import hashlib
import base64
import gzip
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from pressure import Pressure, Sampler, LIMITS
from time import monotonic

import relay


class RoomTests(unittest.TestCase):
    def test_version_mismatch_is_pre_admission(self):
        r = relay.Room(self.room.version)
        for watch in (False, True):
            with self.assertRaises(relay.RulesetMismatch) as caught:
                r.join(dict(version="ffffffffffffffff", name="guest", type="watch" if watch else "join"))
            packet = caught.exception.packet()
            self.assertEqual(packet["requiredVersion"], r.version)
            self.assertEqual(packet["code"], "RULESET_MISMATCH")
        self.assertFalse(r.watchers)
        self.assertFalse(r.seats)

    def test_lobby_rejoin_never_claims_an_offline_seat_by_name(self):
        room = relay.Room(self.room.version)
        hello = dict(version=room.version, name="Codex")
        host = room.join(dict(hello, name="host"))
        host.ws = object()
        host.outbox = asyncio.Queue()
        old = room.join(hello)
        old.disconnected = True
        with self.assertRaisesRegex(ValueError, "同名离线"):
            room.join(dict(hello, name=" Codex "))
        self.assertEqual(len(room.seats), 2)
        self.assertIs(room.join(dict(hello, token=old.key)), old)
        self.assertEqual(len(room.seats), 2)
        room.advance(old.away + 26)
        self.assertEqual(room.seats, [host])
        self.assertIsNot(room.join(hello), old)

    def test_civilization_registry(self):
        self.assertEqual(tuple(json.loads(Path(relay.__file__).with_name("civilizations.json").read_text())), relay.CIVILIZATIONS)
        for choice in relay.CIVILIZATIONS:
            room = relay.Room(self.room.version)
            player = room.join(dict(version=room.version, name="player", civilization=choice))
            self.assertEqual(player.civilization, choice)

    def setUp(self):
        relay.ROOMS.clear()
        relay.PRESSURE = Pressure()
        relay.REJECTIONS.clear()
        self.room = relay.Room("0123456789abcdef")
        self.people = [self.join(i) for i in range(8)]

    def join(self, i):
        p = self.room.join(dict(version=self.room.version, name=f"p{i}"))
        p.ws = object()
        p.outbox = asyncio.Queue()
        return p

    def start(self):
        for seat in self.people:
            self.room.receive(seat, dict(type="ready"))
            seat.loaded = True
        self.room.receive(self.people[0], dict(type="start"))
        assert self.room.started

    def test_checkpoint_election_validation_retention_and_cutoff(self):
        r = self.room
        r.series = True
        for p in self.people[:2]:
            p.loaded = p.cp = True
        r.started = True
        r.round = 1
        raw = b'{"sample":42}' + bytes(range(256))
        digest = hashlib.sha256(raw).hexdigest()
        def submit(turn, mismatch=False, broken=False):
            r.turn = turn
            r.request_checkpoint()
            job = r.upload
            self.assertEqual(job.writer, self.people[(turn // 300 - 1) % 2])
            other = self.people[0] if job.writer is self.people[1] else self.people[1]
            proof = dict(type="cpProof", at=turn, round=1, hash="abc", digest=digest, proof=digest)
            self.assertFalse(job.receive(r, job.writer, proof))  # no normal check yet
            for peer in (job.writer, other):
                r.receive(peer, dict(type="check", at=turn, hash="abc", round=1))
            self.assertFalse(job.receive(r, job.writer, dict(proof, round=2)))
            self.assertFalse(job.receive(r, job.writer, dict(proof, hash="bcd")))
            self.assertTrue(job.receive(r, job.writer, proof))
            packed = gzip.compress(raw)
            if broken:
                packed = packed[:-1]
            part = dict(type="cpPart", at=turn, round=1, bytes=len(packed),
                        offset=0, data=base64.b64encode(packed).decode())
            self.assertFalse(job.receive(r, other, part))
            self.assertFalse(job.receive(r, job.writer, dict(part, offset=1)))
            self.assertFalse(job.receive(r, job.writer, dict(part, bytes=relay.CP_LIMIT+1)))
            self.assertTrue(job.receive(r, job.writer, part))
            self.assertIsNotNone(r.upload)  # wait for independent proof
            self.assertTrue(job.receive(r, other, dict(proof, proof="0"*64) if mismatch else proof))
            self.assertIsNone(r.upload)
        submit(300)
        submit(600, mismatch=True)
        submit(900, broken=True)
        self.assertEqual([cp["at"] for cp in r.checkpoints], [300])
        submit(1200)
        submit(1500)
        self.assertEqual([cp["at"] for cp in r.checkpoints], [1200,1500])
        hello = dict(version=r.version, round=1, cp=1)
        self.assertIsNone(r.checkpoint_for(hello, 0, 1199))
        self.assertIsNone(r.checkpoint_for(dict(hello, cp=0), 0, 1500))
        self.assertIsNone(r.checkpoint_for(dict(hello, version="bad"), 0, 1500))
        self.assertEqual(r.checkpoint_for(hello, 0, 1499)["at"],1200)
        self.assertEqual(r.checkpoint_for(hello, 0, 1500)["at"],1500)
        self.assertEqual(r.checkpoint_for(dict(hello, beforeCP=1500), 0, 1500)["at"],1200)
        self.assertIsNone(r.checkpoint_for(hello, 1490, 1500))
        self.assertIsNone(r.checkpoint_for(hello, 1500, 1900))
        r.reset_game()
        self.assertFalse(r.checkpoints)
        self.assertIsNone(r.upload)

    def test_checkpoint_single_human_budget_and_timeout(self):
        r, p = self.room, self.people[0]
        r.series = r.started = p.cp = p.loaded = True
        r.round = 1
        r.turn = 300
        r.request_checkpoint()
        self.assertEqual(list(r.upload.peers),[p])
        r.turn = 451
        r.request_checkpoint()
        self.assertIsNone(r.upload)
        r.turn = 600
        r.request_checkpoint()
        r.receive(p, dict(type="check", at=600, hash="abc", round=1))
        raw = b'a'*2048
        proof = dict(type="cpProof", at=600, round=1, hash="abc", digest=hashlib.sha256(raw).hexdigest(), proof="a"*64)
        self.assertTrue(r.upload.receive(r,p,proof))
        packed = gzip.compress(raw)
        r.upload.remaining = 1024
        self.assertFalse(r.upload.receive(r,p,dict(type="cpPart", at=600, round=1, bytes=len(packed),
                        offset=0, data=base64.b64encode(packed).decode())))
        self.assertFalse(r.checkpoints)
        self.assertIsNone(r.upload)

    def test_guest_can_choose_own_team_without_resetting_others(self):
        r = self.room
        host, guest, other = r.seats[:3]
        r.seats.pop()
        other.ready = guest.ready = True
        r.receive(guest, dict(type="team", team=1))
        self.assertEqual(guest.team, 1)
        self.assertTrue(other.ready)
        self.assertFalse(guest.ready)
        guest.ready = True
        r.receive(guest, dict(type="team", seat=0, team=3))
        r.receive(guest, dict(type="team", seat=1, team=1))
        r.join(dict(version=r.version, name="new"))
        self.assertEqual([host.team, guest.team], [1, 1])
        self.assertTrue(other.ready and guest.ready)
        r.receive(host, dict(type="team", seat=2, team=1))
        self.assertFalse(other.ready)
        self.assertTrue(guest.ready)

    def test_civilizations(self):
        r, host, guest = self.room, *self.people[:2]
        change = dict(type="civilization", seat=1, civilization="grove")
        self.assertEqual(guest.civilization, "gale")
        r.receive(host, change)
        self.assertEqual(guest.civilization, "gale")
        r.receive(guest, dict(change, civilization="unknown"))
        self.assertEqual(guest.civilization, "gale")
        guest.ready = True
        r.receive(guest, change)
        self.assertFalse(guest.ready)
        self.assertEqual(r.info(host)["seats"][1]["civilization"], "grove")
        self.start()
        r.receive(guest, dict(change, civilization="crag"))
        self.assertEqual(guest.civilization, "grove")

    def test_bot_civilization(self):
        r = relay.Room(self.room.version)
        p = r.join(dict(version=r.version, name="player", civilization="tide"))
        self.assertEqual(p.civilization, "tide")
        r.receive(p, dict(type="bot"))
        r.receive(p, dict(type="civilization", seat=1, civilization="crag"))
        self.assertEqual(r.seats[1].civilization, "crag")

    def test_permissions(self):
        with self.assertRaisesRegex(ValueError, "已满"):
            self.join(9)
        guest = self.people[-1]
        self.room.receive(guest, dict(type="team", seat=0, team=2))
        self.room.receive(guest, dict(type="start"))
        self.assertEqual(self.people[0].team, 1)
        self.assertFalse(self.room.started)
        with self.assertRaisesRegex(ValueError, "版本"):
            self.room.join(dict(version="different"))
        with self.assertRaisesRegex(ValueError, "重连"):
            self.room.join(dict(version=self.room.version, token="wrong"))
        self.start()
        with self.assertRaisesRegex(ValueError, "已开始"):
            self.join(8)

    def test_private_ping_never_replayed(self):
        r, p = self.room, self.people[0]
        r.receive(p, dict(type="team", seat=2, team=1))
        self.start()
        r.receive(p, dict(type="say", text="hidden", team=True, ping=dict(x=14, z=3)))
        for seat in self.people:
            seen = []
            while not seat.outbox.empty():
                packet = seat.outbox.get_nowait()
                if isinstance(packet, dict) and packet.get("type") == "say":
                    seen.append(packet["text"])
            self.assertEqual(seen, ["hidden"] if seat.team == p.team else [])
        self.assertFalse(r.chat)
        self.assertTrue(relay.valid(dict(op="guard", ids=[1], targets=[2])))
        muster = dict(op="muster", ids=[1, 2], targets=[2], p=dict(x=0,z=0), q=dict(x=2,z=1))
        self.assertFalse(relay.valid(muster))
        self.assertFalse(relay.valid(dict(op="follow", ids=[1], targets=[True])))
        self.assertFalse(relay.valid(dict(op="guard", targets=[1]*201)))
        self.assertFalse(relay.valid(dict(op="tribute", target=True, key="gold")))

    def test_large_group_orders_fit_one_packet(self):
        for op in ("guard", "follow"):
            command = dict(op=op, ids=list(range(8000000, 8000200)),
                           targets=list(range(7000000, 7000200)))
            self.assertTrue(relay.valid(command))
            request = relay.pack(dict(type="cmd", c=command))
            self.assertLessEqual(len(request.encode("utf-8")), relay.MAX_MESSAGE_BYTES)
            command["ids"].append(8000200)
            self.assertFalse(relay.valid(command))

    def test_chat_and_alliances(self):
        offer = dict(op="alliance", target=1, key="offer")
        for action in ("offer", "accept", "decline", "cancel", "break"):
            self.assertTrue(relay.valid(dict(offer, key=action)))
        for bad in [dict(target=True), dict(target=-1), dict(target=8), dict(key="force"),
                    dict(key=[]), dict(ids=[]), dict(seat=1)]:
            self.assertFalse(relay.valid(dict(offer, **bad)))
        r, p = self.room, self.people[0]
        r.receive(p, dict(type="cmd", c=offer))
        self.assertFalse(p.pending)
        r.receive(p, dict(type="team", seat=2, team=1))
        self.start()
        for target in (0, 2):
            r.receive(p, dict(type="cmd", c=dict(offer, target=target)))
        self.assertFalse(p.pending)
        r.receive(p, dict(type="say", who=4, text="hello   world"))
        r.receive(p, dict(type="cmd", seat=4, c=offer))
        r.advance(monotonic())
        self.assertEqual(json.loads(r.log[-1]), [1, [[0, offer]]])
        for seat in self.people:
            frames = []
            while not seat.outbox.empty():
                msg = seat.outbox.get_nowait()
                if isinstance(msg, dict) and msg.get("type") == "say":
                    frames.append(msg)
            self.assertEqual(frames, [dict(type="say", who=0, text="hello world")])

    def test_order_and_replay(self):
        self.start()
        for i in (7, 2, 4, 1):
            self.room.receive(self.people[i], dict(type="cmd", seat=0, c=dict(op="orders", ids=[i+1])))
        self.room.advance(monotonic())
        self.room.advance(monotonic())
        self.assertEqual(self.room.turn, 2)
        self.assertEqual(len(self.room.log), 1)
        self.assertEqual([i for i, c in json.loads(self.room.log[0])[1]], [1, 2, 4, 7])
        self.people[0].ws = None
        self.room.advance(monotonic()+122)
        self.assertEqual(json.loads(self.room.log[-1]), [3, [[0, {"op": "resign"}]]])

    def test_divergence(self):
        self.start()
        for _ in range(50):
            self.room.advance(monotonic())
        self.room.receive(self.people[0], dict(type="check", at=50, hash="123"))
        self.room.receive(self.people[4], dict(type="check", at=50, hash="124"))
        self.assertTrue(self.room.fail)

    def mismatch(self):
        r = self.room
        r.seats = r.seats[:2]
        a, b = r.seats
        r.series = a.can_rebuild = b.can_rebuild = True
        b.ready = True
        r.receive(a, dict(type="start", round=0))
        for p in r.seats:
            r.receive(p, dict(type="loaded", round=1))
        r.receive(a, dict(type="cmd", round=1, c=dict(op="formation", key="box")))
        for _ in range(53):
            r.advance(monotonic())
        self.assertEqual(r.turn, 53)
        self.assertTrue(r.log)
        r.receive(a, dict(type="check", round=1, at=50, hash="1"))
        r.receive(b, dict(type="check", round=1, at=50, hash="2"))
        self.assertFalse(r.fail)
        self.assertTrue(r.info(a)["rebuilding"])
        return r, a, b

    def test_rebuild_checks_current_head_before_resuming(self):
        r, a, b = self.mismatch()
        self.assertEqual(r.info(a)["epoch"], 53)
        r.receive(a, dict(type="loaded", round=1, epoch=53, hash="3"))
        r.receive(b, dict(type="loaded", round=1, epoch=50, hash="3"))
        r.receive(a, dict(type="cmd", round=1, c=dict(op="resign")))
        r.advance(monotonic())
        self.assertFalse(a.resigned)
        self.assertEqual(r.turn, 53)
        r.receive(b, dict(type="loaded", round=1, epoch=53, hash="3"))
        r.advance(monotonic())
        self.assertFalse(r.info(a)["rebuilding"])
        self.assertEqual(r.turn, 54)
        self.assertTrue(r.log)
        for _ in range(46):
            r.advance(monotonic())
        r.receive(a, dict(type="check", round=1, at=100, hash="1"))
        r.receive(b, dict(type="check", round=1, at=100, hash="2"))
        self.assertEqual(r.info(b)["abortedAt"], 100)
        self.assertFalse(r.started or r.fail or r.log)

    def test_rebuild_failure_or_timeout_preserves_lobby(self):
        for timeout in (True, False):
            self.setUp()
            r, a, b = self.mismatch()
            teams = [s.team for s in r.seats]
            if timeout:
                r.advance(r.rebuild_until + 1)
            else:
                r.receive(a, dict(type="loaded", round=1, epoch=53, hash="3"))
                r.receive(b, dict(type="loaded", round=1, epoch=53, hash="4"))
            self.assertFalse(r.started or r.fail or r.completed)
            self.assertIs(relay.ROOMS[r.code], r)
            self.assertEqual(r.info(b)["abortedAt"], 53)
            self.assertEqual([s.team for s in r.seats], teams)
            r.receive(b, dict(type="ready", round=1))
            r.receive(a, dict(type="start", round=1))
            self.assertEqual(r.round, 2)
            self.assertNotIn("abortedAt", r.info(b))

    def test_series(self):
        r = self.room
        r.series = True
        p, guest = self.people[:2]
        r.seats = [p, guest, relay.Seat("CPU", 1, True)]
        r.map = "islands"
        keys = r.code, r.watch_code, p.key, guest.key
        def send(peer, typ, **data):
            r.receive(peer, dict(type=typ, round=r.round, **data))

        viewer = r.join(dict(version=r.version, type="watch", batch=True, code=r.watch_code))
        viewer.ws = object()
        viewer.outbox = asyncio.Queue()
        send(p, "say", text="lobby")
        self.assertEqual(viewer.outbox.get_nowait()["text"], "lobby")
        send(viewer, "say", text="spoof")
        self.assertEqual(r.chat_id, 1)
        self.assertNotIn("seed", r.info(p))
        send(guest, "ready")
        send(p, "start")
        seed = r.info(p)["seed"]
        self.assertEqual(seed, r.info(viewer)["seed"])
        self.assertEqual(r.round, 1)
        send(p, "loaded")
        send(guest, "loaded")
        send(guest, "say", text="battle", who=0)
        send(guest, "cmd", c=dict(op="resign"))
        now = monotonic()
        r.advance(now)
        send(p, "ended")
        send(guest, "ended")
        r.advance(now + .1)
        self.assertFalse(r.return_at)
        r.advance(now + 2.1)
        self.assertTrue(r.started)
        rows = []
        while not viewer.outbox.empty():
            rows.append(viewer.outbox.get_nowait())
        final = [m for m in rows if isinstance(m, dict) and m["type"] == "say"]
        self.assertEqual([(m["who"], m["name"], m["text"]) for m in final], [(1, guest.name, "battle")])
        self.assertLess(next(i for i, m in enumerate(rows) if isinstance(m, bytes)), rows.index(final[0]))
        r.advance(now + 8)
        self.assertIs(relay.ROOMS[r.code], r)
        self.assertEqual((r.code, r.watch_code, p.key, guest.key), keys)
        self.assertEqual(r.map, "islands")
        self.assertEqual([s.ready for s in r.seats], [False, False, True])
        self.assertFalse(any(s.loaded or s.resigned or s.pending for s in r.seats))
        self.assertFalse(r.started or r.finished or r.log or r.hashes or r.archive or r.completed or
                         r.delayed or r.batch or r.bytes or r.turn or r.visible)
        send(p, "start")
        self.assertFalse(r.started)
        send(guest, "ready")
        send(p, "start")
        self.assertNotEqual(seed, r.seed)
        self.assertEqual(r.round, 2)
        r.receive(guest, dict(type="loaded", round=1))
        self.assertFalse(guest.loaded)
        send(guest, "loaded")
        send(p, "loaded")
        r.receive(p, dict(type="cmd", c=dict(op="resign"), round=1))
        r.receive(p, dict(type="ended", round=1))
        r.advance(now + 9)
        self.assertEqual(r.turn, 1)
        self.assertFalse(r.completed or p.resigned or r.log)
        self.assertEqual(r.through(viewer), 0)

    def test_series_history(self):
        r = self.room
        r.series = True
        for i in range(30):
            r.receive(self.people[0], dict(type="say", text=str(i), round=0))
        self.assertEqual(len(r.chat), 25)
        peer = r.join(dict(version=r.version, type="watch", code=r.watch_code))
        peer.ws = object()
        peer.outbox = asyncio.Queue()
        r.send_chat(peer)
        r.send_chat(peer)
        self.assertEqual(peer.outbox.qsize(), 25)
        self.assertEqual(peer.outbox.get_nowait()["text"], "5")

    def test_read_only_spectators(self):
        r = self.room
        hello = dict(type="watch", version=r.version, code=r.watch_code)
        self.assertNotEqual(r.code, r.watch_code)
        self.assertEqual(r.info(self.people[0])["watchCode"], r.watch_code)
        self.assertNotIn("watchCode", r.info(self.people[1]))
        with self.assertRaises(ValueError):
            r.join(dict(hello, code=r.code))
        with self.assertRaises(ValueError):
            r.join(dict(hello, token=self.people[0].key))
        viewer = r.join(hello)
        viewer.ws = object()
        viewer.outbox = asyncio.Queue()
        self.assertEqual(r.info(viewer)["code"], r.watch_code)
        self.assertNotIn("watchCode", r.info(viewer))
        r.receive(viewer, dict(type="start"))
        r.receive(viewer, dict(type="remove", seat=1))
        self.assertFalse(r.started)
        self.assertEqual(len(r.seats), 8)
        self.start()
        for _ in range(relay.MAX_WATCHERS-1):
            r.join(hello)
        with self.assertRaisesRegex(ValueError, "观战人数已满"):
            r.join(hello)
        for _ in range(50):
            r.advance(monotonic())
        r.receive(self.people[0], dict(type="say", text="private"))
        for msg in (dict(type="cmd", c=dict(op="resign")), dict(type="ended"),
                    dict(type="check", at=50, hash="bad"), dict(type="loaded")):
            r.receive(viewer, msg)
        r.advance(monotonic())
        self.assertFalse(r.hashes or r.completed or r.log)
        self.assertEqual(r.turn, 51)
        self.assertEqual(r.through(viewer), 0)
        r.release_watch(monotonic()+3)
        frames = []
        while not viewer.outbox.empty():
            msg = viewer.outbox.get_nowait()
            frames.append(json.loads(msg) if isinstance(msg, bytes) else msg)
        self.assertEqual(frames[-1], [51, []])
        self.assertFalse(any(isinstance(m, dict) and m["type"] == "say" for m in frames))
        for p in self.people:
            r.receive(p, dict(type="ended"))
        r.advance(monotonic())
        self.assertNotIn(r.code, relay.ROOMS)
        self.assertEqual(viewer.outbox.get_nowait()["type"], "retired")
        for player in self.people:
            while not player.outbox.empty():
                last = player.outbox.get_nowait()
            self.assertEqual(last["type"], "retired")

    def test_watch_delay_and_final_batch(self):
        self.start()
        r = self.room
        now = monotonic()
        hello = dict(type="watch", version=r.version, code=r.watch_code)
        old = r.join(hello)
        modern = r.join(dict(hello, batch=True))
        for v in (old, modern):
            v.ws = object()
            v.outbox = asyncio.Queue()
        for i in range(1, 8):
            if i in (2, 5, 7):
                op = "resign" if i == 7 else "hold"
                r.receive(self.people[0], dict(type="cmd", c=dict(op=op)))
            r.advance(now+i/10)
        for p in self.people:
            r.receive(p, dict(type="ended"))
        r.advance(now+2.09)
        self.assertTrue(r.info(self.people[0])["seats"][0]["resigned"])
        self.assertFalse(r.info(modern)["seats"][0]["resigned"])
        self.assertTrue(old.outbox.empty() and modern.outbox.empty())
        r.advance(now+2.32)
        self.assertEqual((r.through(old), r.through(modern)), (3, 0))
        self.assertEqual([json.loads(old.outbox.get_nowait())[0] for _ in range(3)], [1, 2, 3])
        self.assertTrue(modern.outbox.empty())
        r.advance(now+2.61)
        self.assertEqual(r.turn, 7)
        self.assertEqual((r.through(old), r.through(modern)), (6, 5))
        hold = [[0, dict(op="hold")]]
        self.assertEqual(json.loads(modern.outbox.get_nowait()), [1, [], hold, [], [], hold])
        self.assertIn(r.code, relay.ROOMS)
        self.assertFalse(r.info(old)["seats"][0]["resigned"])
        r.advance(now+2.71)
        self.assertEqual(json.loads(modern.outbox.get_nowait()), [6, [], [[0, dict(op="resign")]]])
        self.assertTrue(modern.outbox.get_nowait()["seats"][0]["resigned"])
        self.assertEqual(modern.outbox.get_nowait()["type"], "retired")
        self.assertNotIn(r.code, relay.ROOMS)

    def test_delayed_late_join(self):
        self.start()
        r = self.room
        now = monotonic()
        for i in range(1, 29):
            if i in (1, 5, 8, 9, 22):
                r.receive(self.people[0], dict(type="cmd", c=dict(op="hold")))
            if i == 9:
                r.chunk_size = 32768
            r.advance(now+i/10)
        r.release_watch(now+2.81)
        viewer = r.join(dict(type="watch", version=r.version, code=r.watch_code, batch=True))
        viewer.ws = object()
        viewer.outbox = asyncio.Queue()
        self.assertEqual((r.visible, r.through(viewer)), (8, 5))
        replay = r.replay(1, r.through(viewer))
        r.release_watch(now+3.01)
        self.assertEqual([json.loads(frame)[0] for frame in replay], [5])
        self.assertEqual([json.loads(frame)[0] for frame in r.replay(5, r.through(viewer))], [8, 9])
        self.assertEqual([json.loads(frame)[0] for frame in r.replay(5)], [8, 9, 22])
        hold = [[0, dict(op="hold")]]
        self.assertEqual(json.loads(viewer.outbox.get_nowait()), [6, [], [], hold, hold, []])
        self.assertTrue(viewer.outbox.empty())

    def test_wire_compatibility(self):
        r = relay.Room("9fb1af296cae7eaa")
        r.join(dict(version="e94a8a0b9f5e298b"))
        with self.assertRaisesRegex(ValueError, "版本"):
            r.join(dict(version="deadbeef12345678"))

    def test_pool_and_reconnect(self):
        request = dict(type="join", version=self.room.version, code="")
        for _ in range(15):
            relay.admit(request)
        self.assertEqual(relay.capacity()["rooms"], 16)
        self.assertNotIn("rooms", relay.capacity()["limits"])
        other = list(relay.ROOMS.values())[1:]
        for i in range(relay.PLAYER_SLOTS - relay.capacity()["slots"]):
            relay.admit(dict(request, code=other[i % len(other)].code))
        with self.assertRaisesRegex(relay.Busy, "玩家席位"):
            relay.admit(request)
        self.assertEqual(relay.capacity()["rooms"], 16)
        with self.assertRaisesRegex(relay.Busy, "玩家席位"):
            relay.admit(dict(request, code=other[0].code))
        for i in range(relay.VIEWER_SLOTS):
            relay.admit(dict(request, code=other[i % len(other)].watch_code, type="watch"))
        with self.assertRaisesRegex(ValueError, "观战人数"):
            relay.admit(dict(request, code=self.room.watch_code, type="watch"))
        self.people[0].ws = None
        joined, seat = relay.admit(dict(request, code=self.room.code, token=self.people[0].key))
        self.assertIs(seat, self.people[0])
        self.assertIs(joined, self.room)
        self.assertEqual(relay.capacity()["slots"], relay.PLAYER_SLOTS)
        self.assertNotIn(self.room.code, json.dumps(relay.capacity()))

    def test_replay_boundaries(self):
        self.start()
        for i in range(7):
            if i % 2:
                self.room.receive(self.people[0], dict(type="cmd", c=dict(op="stop")))
            self.room.advance(monotonic())
        self.assertEqual([json.loads(x)[0] for x in self.room.replay(0)], [2, 4, 6])
        self.assertEqual([json.loads(x)[0] for x in self.room.replay(2)], [4, 6])
        self.assertEqual([json.loads(x)[0] for x in self.room.replay(3)], [4, 6])
        self.assertEqual(list(self.room.replay(6)), [])
        self.room.retire()
        self.assertEqual(list(self.room.replay(0)), [])

    def test_compressed_replay_snapshot(self):
        self.start()
        room = self.room
        for i in range(100):
            room.receive(self.people[0], dict(type="cmd", c=dict(op="stop", ids=list(range(200)))))
            room.advance(monotonic())
        self.assertGreater(len(room.archive), 1)
        start = room.archive[0][0]-1
        frames = room.replay(start)
        room.receive(self.people[0], dict(type="cmd", c=dict(op="stop")))
        room.advance(monotonic())
        room.retire()
        self.assertEqual([json.loads(x)[0] for x in frames], list(range(start+1, 101)))

    def test_pressure_preserves_lobby_and_play(self):
        host = self.people[0]
        req = dict(type="join", code="", version=self.room.version)
        other, _ = relay.admit(req)
        for p in self.people[1:]:
            self.room.receive(p, dict(type="ready"))
        for _ in range(10):
            relay.PRESSURE.update(1, {"egress": .9})
        for packet in (req, dict(req, type="watch", code=other.watch_code)):
            with self.assertRaises(relay.Busy) as error:
                relay.admit(packet)
            self.assertEqual(error.exception.packet()["code"], "SERVER_BUSY")
            self.assertEqual(error.exception.packet()["retryAfterSeconds"], 30)
        joined, _ = relay.admit(dict(req, code=other.code))
        self.assertIs(joined, other)
        self.room.receive(host, dict(type="start"))
        self.assertFalse(self.room.started)
        self.assertTrue(all(p.ready for p in self.people[1:]))
        while not host.outbox.empty():
            notice = host.outbox.get_nowait()
        self.assertEqual((notice["type"], notice["code"]), ("hint", "SERVER_BUSY"))
        self.assertEqual(relay.capacity()["rejected"], {"no_new_games": 3})
        for _ in range(15):
            relay.PRESSURE.update(1, {"egress": .4})
        self.room.receive(host, dict(type="start"))
        self.assertTrue(self.room.started)
        for p in self.people:
            p.loaded = True
        for _ in range(5):
            relay.PRESSURE.update(1, {"relayCpu": .95})
        for attempt in (req, dict(req, code=other.code), dict(req, type="watch", code=other.watch_code)):
            with self.assertRaises(relay.Busy):
                relay.admit(attempt)
        self.room.advance(monotonic())
        self.assertEqual(self.room.turn, 1)
        host.ws = None
        with self.assertRaisesRegex(ValueError, "重连"):
            relay.admit(dict(req, code=other.code, token="invalid"))
        _, seat = relay.admit(dict(req, code=self.room.code, token=host.key))
        self.assertIs(seat, host)
        self.assertEqual(relay.capacity()["rejected"]["reconnect_only"], 3)

    def test_invalid_commands(self):
        for c in (None, [1], dict(op="start"), dict(op="orders", ids=[-4]),
                  dict(op="orders", ids=[1]*201), dict(op="build", target={}),
                  dict(op="orders", p=dict(x=float("nan"), z=0))):
            self.assertFalse(relay.valid(c))


class PressureTests(unittest.TestCase):
    def test_continuous_thresholds_and_recovery(self):
        for key, (high, low, duration) in LIMITS.items():
            guard = Pressure()
            for _ in range(duration-1):
                guard.update(1, {key: high+.01})
            guard.update(1, {key: high})
            for _ in range(duration-1):
                guard.update(1, {key: high+.01})
            self.assertEqual(guard.mode, "open")
            guard.update(1, {key: high+.01})
            self.assertEqual(guard.mode, "no_new_games" if key == "egress" else "reconnect_only")
            for _ in range(14):
                guard.update(1, {key: low-.01})
            guard.update(1, {})
            guard.update(1, {key: low})
            for _ in range(14):
                guard.update(1, {key: low-.01})
            self.assertIn(key, guard.active)
            guard.update(1, {key: low-.01})
            self.assertEqual(guard.mode, "open")

    def test_independent_reasons(self):
        guard = Pressure()
        for _ in range(10):
            guard.update(1, {"egress": .9, "hostCpu": .95})
        self.assertEqual(guard.mode, "reconnect_only")
        for _ in range(15):
            guard.update(1, {"egress": .72, "hostCpu": .32})
        self.assertEqual(guard.mode, "no_new_games")

    def test_counters(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root/"net").mkdir()
            sampler = Sampler(root, root)
            self.assertEqual(sampler.sample(1), {})
            (root/"net/route").write_text("header\neth0 00000000 00 0003 0 0 100\n")
            (root/"meminfo").write_text("MemTotal: 1000 kB\nMemAvailable: 450 kB\n")
            (root/"cpu.max").write_text("40000 100000")
            (root/"memory.high").write_text("1000")
            (root/"memory.current").write_text("710")
            def write(t):
                (root/"stat").write_text(f"cpu {70*t} 0 0 {30*t} 0 0 0 0 0 0")
                (root/"cpu.stat").write_text(f"usage_usec {360000*t}")
                (root/"net/dev").write_text(f"lo: 0 0 0 0 0 0 0 0 {900000*t}\n"
                                             f"eth0: 0 0 0 0 0 0 0 0 {300000*t}\n")
            write(1)
            sampler.sample(1)
            write(3)
            self.assertEqual(sampler.sample(2), dict(egress=.8, hostCpu=.7,
                             hostMemory=.55, relayMemory=.71, relayCpu=.9))
            write(0)
            self.assertNotIn("egress", sampler.sample(1))


if __name__ == "__main__":
    unittest.main()
