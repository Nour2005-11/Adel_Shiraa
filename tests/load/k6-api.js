// ADL load test (SRS NFR-09 / NFR-11): 100 concurrent users, 95% of API calls under 500 ms.
//   k6 run tests/load/k6-api.js                       # one server: BASE=http://127.0.0.1:8000
//   k6 run -e PORTS=8101-8108 tests/load/k6-api.js    # several PHP workers on consecutive ports
// The server under test should run with raised rate limits (ADL_RATE_API / ADL_RATE_LOGIN in its
// process environment), otherwise the 100 req/min/user limit (NFR-04) is what gets measured.
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

const ports = (__ENV.PORTS || "").split("-").map(Number);
const BASES = ports.length === 2
  ? Array.from({ length: ports[1] - ports[0] + 1 }, (_, i) => `http://127.0.0.1:${ports[0] + i}/api/v1`)
  : [`${__ENV.BASE || "http://127.0.0.1:8000"}/api/v1`];

const USERS = ["heba@adl.ps", "layan@adl.ps", "sami@adl.ps", "nour@adl.ps", "mahmoud@adl.ps", "rana@adl.ps"];
const byEndpoint = {};
["households", "household", "aid", "coverage", "dashboard", "duplicates", "check", "distributions"].forEach(
  (k) => (byEndpoint[k] = new Trend(`t_${k}`, true))
);

export const options = {
  scenarios: {
    users: {
      executor: "ramping-vus",
      stages: [
        { duration: "20s", target: 100 },
        { duration: "60s", target: 100 },
        { duration: "10s", target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<500"], // NFR-09
    http_req_failed: ["rate<0.01"],
  },
};

export function setup() {
  const tokens = {};
  for (const email of USERS) {
    const r = http.post(`${BASES[0]}/auth/login`, JSON.stringify({ email, password: "demo1234" }), {
      headers: { "Content-Type": "application/json", Accept: "application/json" },
    });
    tokens[email] = r.json("data.accessToken");
  }
  return tokens;
}

export default function (tokens) {
  const base = BASES[__VU % BASES.length];
  // Mostly staff who see household data; a few donors (aggregated screens only).
  const email = __VU % 10 === 0 ? "rana@adl.ps" : USERS[__VU % 5];
  const h = { headers: { Authorization: `Bearer ${tokens[email]}`, Accept: "application/json", "Content-Type": "application/json" } };
  const get = (name, path) => {
    const r = http.get(base + path, Object.assign({ tags: { name } }, h));
    byEndpoint[name].add(r.timings.duration);
    // A real API answer: JSON envelope with data and no error (guards against error pages returning 200).
    check(r, { [`${name} ok`]: (x) => x.status === 200 && (() => { try { return x.json("error") === null && x.json("data") !== null; } catch { return false; } })() });
    return r;
  };

  if (email === "rana@adl.ps") {
    get("dashboard", "/reports/dashboard");
    get("coverage", "/coverage");
  } else {
    const list = get("households", `/households?pageSize=25&page=${1 + (__ITER % 4)}`);
    const first = list.json("data.0.id");
    if (first) get("household", `/households/${first}`);
    get("aid", "/aid-records?pageSize=25");
    if (email !== "mahmoud@adl.ps") get("coverage", "/coverage");   // distribution staff have no map access (SRS §9.4)
    get("dashboard", "/reports/dashboard");
    if (email === "sami@adl.ps" || email === "heba@adl.ps") get("duplicates", "/duplicates?pageSize=20");
    if (email === "layan@adl.ps" || email === "mahmoud@adl.ps") get("distributions", "/distributions");
    if (email === "nour@adl.ps") {
      const r = http.post(base + "/households/check-duplicate", JSON.stringify({ headName: "احمد محمد النجار", regionId: "gaza" }),
        Object.assign({ tags: { name: "check" } }, h));
      byEndpoint.check.add(r.timings.duration);
    }
  }
  // Think time between screens (seconds). Default 1–3 s is a stress profile; -e THINK=5-10 is a human-paced profile.
  const [tMin, tMax] = (__ENV.THINK || "1-3").split("-").map(Number);
  sleep(tMin + Math.random() * (tMax - tMin));
}
