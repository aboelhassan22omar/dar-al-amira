import { CheckoutSuccess } from "@/components/checkout-success";
export default async function Success({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  return <CheckoutSuccess order={order} />;
}
