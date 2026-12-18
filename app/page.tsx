import { cookies } from "next/headers";
import { Play } from "lucide-react";
import { findProject, guidedCookie, hasProgress, visitorId } from "@/lib/database";
import styles from "./entrance.module.css";

export const metadata = {
  title: "Can checkout move to Nov 25? · Independent concept for Sumnote",
  description: "Compare two checkout deadlines against a Black Friday launch in a one-minute interactive demo.",
};

export default async function Home() {
  const visitor = visitorId((await cookies()).get(guidedCookie)?.value);
  const saved = await findProject(visitor);
  const resume = saved && hasProgress(saved);
  const resolved = saved?.proposal?.receipt;
  const review = resolved || saved?.proposal?.edits?.some(edit => edit.actor === "Alex");

  return <main className={styles.entrance}>
    <header>
      <span>Independent concept for <strong>Sumnote</strong></span>
      <a href="/playground">Open playground</a>
    </header>
    <section>
      <h1>Can checkout move to <em>Nov 25</em> <br />and still launch on time?</h1>
      <p>Compare two deadlines against the <strong>Black Friday release.</strong></p>
      <a className={styles.start} href={review ? "/demo/review" : "/demo"}>
        <span><Play fill="currentColor" aria-hidden="true" /></span>
        {resolved ? "View saved decision" : resume ? "Resume guided demo" : "Start guided demo"}
        {!resume && <small>≈ 1 min</small>}
      </a>
    </section>
  </main>;
}
