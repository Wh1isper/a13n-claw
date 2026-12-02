import { bridgeVersion, type AppContribution } from "@a13n/console";
import { ClawApp } from "./pages/claws";
export { compactNumber } from "./pages/overview";

export default {
  bridge: bridgeVersion,
  navigation: { label: { en: "Claw", "zh-CN": "Claw" }, icon: "robot" },
  pages: [
    { id: "claws", label: { en: "Claw", "zh-CN": "Claw" }, component: ClawApp },
  ],
} satisfies AppContribution;
