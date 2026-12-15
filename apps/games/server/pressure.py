"""Local, read-only load sampling. No per-user data or cloud API calls."""
from pathlib import Path

# name: block at this fraction, release below this fraction, seconds to trip.
LIMITS = {
    "egress": (0.80, 0.65, 10),
    "relayCpu": (0.85, 0.70, 5),
    "relayMemory": (0.90, 0.80, 5),
    "hostCpu": (0.90, 0.75, 5),
    "hostMemory": (0.90, 0.80, 5),
}
RECOVERY_SECONDS = 15
EGRESS_BPS = 3_000_000
CGROUP = Path("/sys/fs/cgroup/system.slice/river-relay.service")


class Pressure:
    def __init__(self):
        self.active = set()
        self.elapsed = dict.fromkeys(LIMITS, 0)
        self.values = {}

    def update(self, seconds, values):
        self.values = values
        for key, (high, low, delay) in LIMITS.items():
            value = values.get(key)
            blocked = key in self.active
            # A missing sensor or a stalled sample cannot prove a sustained
            # spike or recovery. Other metrics and fixed limits stay active.
            if (value is None or not 0 < seconds <= 3
                    or not (value < low if blocked else value > high)):
                self.elapsed[key] = 0
                continue
            self.elapsed[key] += seconds
            if self.elapsed[key] >= (RECOVERY_SECONDS if blocked else delay):
                if blocked:
                    self.active.remove(key)
                else:
                    self.active.add(key)
                self.elapsed[key] = 0

    @property
    def mode(self):
        if self.active - {"egress"}:
            return "reconnect_only"
        if self.active:
            return "no_new_games"
        return "open"

    def report(self):
        return dict(mode=self.mode, reasons=sorted(self.active),
                    percent={k: round(v*100, 1) for k, v in self.values.items()},
                    unavailable=sorted(LIMITS.keys()-self.values.keys()))


def read_counter(path, extract):
    try:
        return extract(path.read_text(encoding="ascii"))
    except (OSError, ValueError, IndexError, KeyError, StopIteration, ZeroDivisionError):
        return None


def host_cpu(text):
    fields = list(map(int, text.splitlines()[0].split()[1:9]))
    total = sum(fields)
    return total - fields[3] - fields[4], total


def host_memory(text):
    fields = {s[0]: int(s[1]) for s in map(str.split, text.splitlines())
              if s[0] in ("MemTotal:", "MemAvailable:")}
    return 1 - fields["MemAvailable:"]/fields["MemTotal:"]


class Sampler:
    """Sample the ECS uplink (including nginx) and the actual service cgroup."""
    def __init__(self, proc=Path("/proc"), group=CGROUP):
        self.proc = proc
        self.group = group
        self.previous = {}

    def sample(self, seconds):
        values = {}
        current = {}

        def rate(key, reading):
            if reading is None:
                return
            current[key] = reading
            if key in self.previous:
                before, scale = self.previous[key]
                delta, span = reading[0]-before, reading[1]-scale
                if delta >= 0 and span > 0:
                    values[key] = delta/span

        # Only the default-route device. The nginx-to-relay loopback traffic
        # and other virtual devices would double-count outgoing bytes.
        interface = read_counter(self.proc/"net/route", lambda text: min(
            (int(f[6]), f[0]) for f in map(str.split, text.splitlines()[1:])
            if f[1] == "00000000" and f[0] != "lo" and int(f[3], 16) & 1)[1])
        tx = read_counter(self.proc/"net/dev", lambda text: next(
            int(line.split(":")[1].split()[8]) for line in text.splitlines()
            if line.partition(":")[0].strip() == interface))
        if tx is not None and interface == self.previous.get("interface"):
            old = self.previous.get("tx")
            if old is not None and tx >= old and seconds > 0:
                values["egress"] = (tx-old)*8/(seconds*EGRESS_BPS)
        current.update(interface=interface, tx=tx)
        rate("hostCpu", read_counter(self.proc/"stat", host_cpu))
        used = read_counter(self.proc/"meminfo", host_memory)
        if used is not None:
            values["hostMemory"] = used

        quota = read_counter(self.group/"cpu.max", lambda text:
                             int(text.split()[0])/int(text.split()[1]))
        usage = read_counter(self.group/"cpu.stat", lambda text:
                             int(dict(map(str.split, text.splitlines()))["usage_usec"]))
        if usage is not None and quota:
            prev = self.previous.get("usage")
            if prev is not None and usage >= prev and seconds > 0:
                values["relayCpu"] = (usage-prev)/(seconds*1_000_000*quota)
        current["usage"] = usage
        high = read_counter(self.group/"memory.high", int)
        memory = read_counter(self.group/"memory.current", int)
        if high and memory is not None:
            values["relayMemory"] = memory/high
        self.previous = current
        return values
