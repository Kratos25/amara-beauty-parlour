import RewardFlow from "@/components/rewards/RewardFlow";

// Customer's personal feedback & reward page, opened from the counter QR.
// (Next.js 16: route params arrive as a Promise.)
export default async function RewardLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <RewardFlow token={token.toLowerCase()} />;
}
