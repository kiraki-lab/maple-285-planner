import { summary } from "./exp-meta.mjs";
import ChallengersPlanner from "./exp-planner";
import "./exp-screen.css";

export const dynamic = "force-static";

export const metadata = {
  ...summary,
  openGraph: { ...summary, type: "website", url: "./challengers/" },
  twitter: { ...summary, card: "summary" },
};

export default function Page() {
  return <ChallengersPlanner />;
}
