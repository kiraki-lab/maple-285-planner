import LiberationPlanner from "./liberation";
import "../challengers/exp-screen.css";

export const dynamic = "force-static";

const summary = {
  title: "해방 계산기 | 제네시스 무기 해방 날짜",
  description: "모은 어둠의 흔적과 잡는 보스를 고르면 해방 날짜와, 이번 달 검은 마법사를 잡았을 때 며칠 빨라지는지 보여 줍니다.",
};

export const metadata = {
  ...summary,
  openGraph: { ...summary, type: "website", url: "./liberation/" },
  twitter: { ...summary, card: "summary" },
};

export default function Page() {
  return <LiberationPlanner />;
}
