import test from "node:test";
import assert from "node:assert/strict";
import {
  CLOSING_SOON_DAYS,
  computeRegistrationState,
  registrationAction,
  validateRegistration,
  type RegistrationWindow,
  validateMembers,
  type RegistrationValues,
} from "../src/lib/registration.ts";

function win(over: Partial<RegistrationWindow>): RegistrationWindow {
  return {
    today: "2026-12-14",
    nowIso: "2026-12-14T10:00:00+06:00",
    deadline: null,
    opensAt: null,
    maxEntries: null,
    registered: 0,
    ...over,
  };
}

test("open when no deadline and no capacity", () => {
  assert.equal(computeRegistrationState(win({})), "open");
});

test("closed once the deadline day has passed (deadline day itself still open)", () => {
  assert.equal(computeRegistrationState(win({ deadline: "2026-12-13" })), "closed");
  assert.equal(computeRegistrationState(win({ deadline: "2026-12-14" })), "closing_soon");
});

test("closing soon within the window", () => {
  assert.equal(computeRegistrationState(win({ deadline: "2026-12-16" })), "closing_soon");
  assert.equal(
    computeRegistrationState(win({ deadline: "2026-12-14" })),
    "closing_soon",
    "last day counts"
  );
  assert.equal(
    computeRegistrationState(win({ deadline: "2026-12-17" })),
    "closing_soon",
    `day ${CLOSING_SOON_DAYS} counts`
  );
  assert.equal(computeRegistrationState(win({ deadline: "2026-12-18" })), "open");
});

test("not yet open before the opening time", () => {
  assert.equal(
    computeRegistrationState(win({ opensAt: "2026-12-20T09:00:00+06:00" })),
    "not_yet_open"
  );
  assert.equal(
    computeRegistrationState(win({ opensAt: "2026-12-14T09:00:00+06:00" })),
    "open",
    "already past the opening time"
  );
});

test("full when capacity is consumed; waitlist is the action", () => {
  const s = computeRegistrationState(win({ maxEntries: 8, registered: 8 }));
  assert.equal(s, "full");
  assert.equal(registrationAction(s), "waitlist");
  assert.equal(
    computeRegistrationState(win({ maxEntries: 8, registered: 7 })),
    "open"
  );
});

test("closed beats full; full beats closing soon", () => {
  assert.equal(
    computeRegistrationState(
      win({ deadline: "2026-12-13", maxEntries: 1, registered: 1 })
    ),
    "closed"
  );
  assert.equal(
    computeRegistrationState(
      win({ deadline: "2026-12-15", maxEntries: 1, registered: 1 })
    ),
    "full"
  );
});

test("actions per state", () => {
  assert.equal(registrationAction("open"), "register");
  assert.equal(registrationAction("closing_soon"), "register");
  assert.equal(registrationAction("not_yet_open"), null);
  assert.equal(registrationAction("closed"), null);
});

const base: RegistrationValues = {
  teamName: "",
  managerName: "",
  managerPhone: "",
  p1Name: "",
  p1Phone: "",
  p2Name: "",
  p2Phone: "",
  members: [],
  teamLogo: "",
};

test("team roster rules mirror the squad rules", () => {
  assert.equal(validateMembers([]), undefined);
  assert.equal(
    validateMembers([
      { name: "Rahim Uddin", shirt: "9" },
      { name: "Karim Uddin", shirt: "" },
    ]),
    undefined
  );
  assert.match(validateMembers([{ name: "A", shirt: "" }] ) ?? "", /name/);
  assert.match(validateMembers([{ name: "Rahim Uddin", shirt: "1000" }] ) ?? "", /Shirt/);
  assert.match(
    validateMembers([
      { name: "Rahim Uddin", shirt: "7" },
      { name: "Karim Uddin", shirt: "7" },
    ]) ?? "",
    /share shirt number 7/
  );
  assert.match(
    validateMembers(Array.from({ length: 31 }, (_, i) => ({ name: `Player ${i}`, shirt: "" }))) ?? "",
    /at most/
  );
});

test("team registration validates the roster too", () => {
  const e = validateRegistration("team", {
    ...base,
    teamName: "Dhaka Dragons",
    managerName: "Salam Mia",
    managerPhone: "01711-223344",
    members: [{ name: "X", shirt: "" }],
  });
  assert.ok(e.members);
});

test("individual needs the player name and a contact phone", () => {
  const e1 = validateRegistration("individual", base);
  assert.ok(e1.p1Name && e1.p1Phone);
  const e2 = validateRegistration("individual", {
    ...base,
    p1Name: "Rahim Uddin",
    p1Phone: "01711-223344",
  });
  assert.deepEqual(e2, {});
});

test("pair needs both players and phones", () => {
  const e1 = validateRegistration("pair", { ...base, p1Name: "A", p1Phone: "01711223344" });
  assert.ok(e1.p2Name && e1.p2Phone);
  const e2 = validateRegistration("pair", {
    ...base,
    p1Name: "Rahim Uddin",
    p1Phone: "01711223344",
    p2Name: "Karim Uddin",
    p2Phone: "01811223344",
  });
  assert.deepEqual(e2, {});
});

test("team needs team name and captain contact", () => {
  const e1 = validateRegistration("team", base);
  assert.ok(e1.teamName && e1.managerName && e1.managerPhone);
  const e2 = validateRegistration("team", {
    ...base,
    teamName: "Dhaka Dragons",
    managerName: "Salam Mia",
    managerPhone: "+880 1711-223344",
  });
  assert.deepEqual(e2, {});
});

test("bad phones and short names are rejected", () => {
  const e = validateRegistration("individual", {
    ...base,
    p1Name: "A",
    p1Phone: "abc",
  });
  assert.ok(e.p1Name);
  assert.ok(e.p1Phone);
});
