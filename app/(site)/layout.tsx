import { PostHogProvider } from "../posthog-provider";
import { SiteHeader } from "./SiteHeader";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <PostHogProvider>
      <SiteHeader />
      {children}
    </PostHogProvider>
  );
}
