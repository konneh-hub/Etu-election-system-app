import assert from "node:assert/strict";
import test from "node:test";
import { hasPermission, type AuthenticatedUser } from "./access";

const user: AuthenticatedUser = {
  id: "user-1",
  email: "voter@example.edu.sl",
  username: null,
  status: "ACTIVE",
  displayName: "ETU Voter",
  roles: [],
  permissions: [
    { key: "election.public.read", electionId: null, facultyId: null, departmentId: null },
    { key: "election.manage", electionId: "election-1", facultyId: null, departmentId: null },
    {
      key: "reports.read",
      electionId: "election-1",
      facultyId: "faculty-1",
      departmentId: "department-1",
    },
  ],
};

test("permission checks deny by default and honor exact action keys", () => {
  assert.equal(hasPermission(user, "system.manage"), false);
  assert.equal(hasPermission(user, "election.public.read"), true);
});

test("scoped permissions do not authorize a different election or department", () => {
  assert.equal(hasPermission(user, "election.manage", { electionId: "election-2" }), false);
  assert.equal(hasPermission(user, "election.manage", { electionId: "election-1" }), true);
  assert.equal(
    hasPermission(user, "reports.read", {
      electionId: "election-1",
      facultyId: "faculty-1",
      departmentId: "department-2",
    }),
    false,
  );
  assert.equal(
    hasPermission(user, "reports.read", {
      electionId: "election-1",
      facultyId: "faculty-1",
      departmentId: "department-1",
    }),
    true,
  );
});
