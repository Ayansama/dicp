import { Workspace } from "../demo/workspace";

export const dynamic = "force-dynamic";

export default function Playground() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return <Workspace playground configured={!!key && key !== "your_key_here"} />;
}
