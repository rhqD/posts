import asyncio
import unittest
from time import monotonic

import relay


class RoomTests(unittest.TestCase):
    def setUp(self):
        relay.ROOMS.clear()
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

    def test_order_and_replay(self):
        self.start()
        for i in (7, 2, 4, 1):
            self.room.receive(self.people[i], dict(type="cmd", seat=0, c=dict(op="orders", ids=[i+1])))
        self.room.advance(monotonic())
        self.room.advance(monotonic())
        self.assertEqual(self.room.turn, 2)
        self.assertEqual(len(self.room.log), 1)
        self.assertEqual([i for i, c in self.room.log[0][1]], [1, 2, 4, 7])
        self.people[0].ws = None
        self.room.advance(monotonic()+122)
        self.assertEqual(self.room.log[-1], [3, [[0, {"op": "resign"}]]])

    def test_divergence(self):
        self.start()
        for _ in range(50):
            self.room.advance(monotonic())
        self.room.receive(self.people[0], dict(type="check", at=50, hash="123"))
        self.room.receive(self.people[4], dict(type="check", at=50, hash="124"))
        self.assertTrue(self.room.fail)

    def test_invalid_commands(self):
        for c in (None, [1], dict(op="start"), dict(op="orders", ids=[-4]),
                  dict(op="orders", ids=[1]*201), dict(op="build", target={}),
                  dict(op="orders", p=dict(x=float("nan"), z=0))):
            self.assertFalse(relay.valid(c))


if __name__ == "__main__":
    unittest.main()
