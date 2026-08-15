import { matchEmployeeByPin, parseAttLogBody } from "../src/lib/zkteco-attlog.ts";

const tab = parseAttLogBody("1124\t2026-08-15 08:02:00\t0\t1\n1124\t2026-08-15 17:10:00\t1\t1");
if (tab.length !== 2 || tab[0].pin !== "1124") throw new Error("tab parse");

const kv = parseAttLogBody("PIN=1031\tDateTime=2026-08-15 07:58:00\tStatus=0");
if (kv.length !== 1 || kv[0].pin !== "1031") throw new Error("kv parse " + JSON.stringify(kv));

const employees = [
  { id: "a", cardNo: "1124", name: "Hossain", status: "active", biometricPin: "" },
  { id: "b", cardNo: "100203", name: "Officer", status: "active", biometricPin: "9" },
];
if (matchEmployeeByPin("1124", employees)?.id !== "a") throw new Error("card match");
if (matchEmployeeByPin("0001124", employees)?.id !== "a") throw new Error("zero match");
if (matchEmployeeByPin("9", employees)?.id !== "b") throw new Error("bio pin match");
if (matchEmployeeByPin("77", employees)) throw new Error("should unmatched");

console.log("zkteco attlog parse/match OK");
