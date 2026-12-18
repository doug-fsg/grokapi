import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSqliteBusyError } from "./sqlite-busy";

describe("sqlite-busy", () => {
  it("detecta SQLITE_BUSY e SQLITE_BUSY_SNAPSHOT", () => {
    assert.equal(isSqliteBusyError(new Error("SQLITE_BUSY: database is locked")), true);
    assert.equal(isSqliteBusyError(new Error("SQLITE_BUSY_SNAPSHOT")), true);
    assert.equal(isSqliteBusyError(new Error("constraint failed")), false);
  });
});