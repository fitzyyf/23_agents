import { writeFileSync } from "node:fs";

type TestEvent = {
  type: "test:pass" | "test:fail" | string;
  data: {
    name: string;
    details?: {
      type?: "test" | "suite";
      error?: {failureType?: string; cause?: {code?: string}};
    };
    skip?: boolean | string;
    todo?: boolean | string;
  };
};
type Outcome = "pass" | "fail" | "error" | "skip";

/** Write only test identifiers and outcomes from the Node.js test runner. */
export default async function* report(source: AsyncIterable<TestEvent>): AsyncGenerator<never> {
  const destination = process.env.HARNESS_REPORT;
  if (!destination) throw new Error("测试报告需要 HARNESS_REPORT。请通过 gate.mjs 执行");
  const cases: {id: string; outcome: Outcome}[] = [];
  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const {name, details, skip, todo} = event.data;
    if (skip || todo) {
      cases.push({id: name, outcome: "skip"});
      continue;
    }
    if (event.type === "test:pass") {
      if (details?.type !== "suite") cases.push({id: name, outcome: "pass"});
      continue;
    }
    const testError = details?.error;
    // The child cases report their own failures.
    if (testError?.failureType === "subtestsFailed") continue;
    const assertion = testError?.failureType === "testCodeFailure" && testError.cause?.code === "ERR_ASSERTION";
    cases.push({id: name, outcome: assertion ? "fail" : "error"});
  }
  writeFileSync(destination, JSON.stringify({cases}), {encoding: "utf8", flag: "wx", mode: 0o600});
}
