import { copy } from "@/lib/challengers-copy.mjs";
import ChallengersPlanner from "./challengers-planner";
import "./challengers.css";

export const dynamic = "force-static";

const summary = { title: copy.title, description: copy.description };
export const metadata = {
  ...summary,
  openGraph: { ...summary, type: "website", url: "./challengers/" },
  twitter: { ...summary, card: "summary" },
};

export default function Page() {
  return <ChallengersPlanner />;
}
