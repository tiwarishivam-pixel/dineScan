import { TrackOrder } from "@/components/track-order";

type TrackPageProps = {
  params: Promise<{ orderId: string }>;
};

export default async function TrackOrderPage({ params }: TrackPageProps) {
  const { orderId } = await params;
  return <TrackOrder orderId={orderId} />;
}
