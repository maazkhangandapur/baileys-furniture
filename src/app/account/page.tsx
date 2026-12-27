import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AccountDashboard } from "@/components/account/account-dashboard";
import {
  computeCustomerStats,
  getCustomerOrdersWithStatus,
} from "@/lib/orders/customer-orders.server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "My Account | Baileys Furniture",
  description: "Manage your Baileys Furniture profile, orders, and delivery settings.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function AccountPage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login/?next=/account/");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "first_name, last_name, phone, address_line_1, address_line_2, town_city, postcode",
    )
    .eq("id", user.id)
    .maybeSingle();

  const { orders, error: ordersError } = await getCustomerOrdersWithStatus({
    userId: user.id,
    email: user.email,
  });
  const stats = computeCustomerStats(orders);
  const recentOrder = orders[0] ?? null;

  const firstName =
    profile?.first_name ||
    (user.user_metadata?.first_name as string | undefined) ||
    (user.email ? user.email.split("@")[0] : "Customer");
  const lastName =
    profile?.last_name ||
    (user.user_metadata?.last_name as string | undefined) ||
    "";
  const phone =
    profile?.phone ||
    (user.user_metadata?.phone as string | undefined) ||
    null;

  const hasProfileAddress = Boolean(
    profile?.address_line_1?.trim() ||
      profile?.town_city?.trim() ||
      profile?.postcode?.trim(),
  );

  const savedAddress = hasProfileAddress
    ? {
        addressLine1: profile?.address_line_1?.trim() ?? "",
        addressLine2: profile?.address_line_2?.trim() || null,
        townCity: profile?.town_city?.trim() ?? "",
        postcode: profile?.postcode?.trim() ?? "",
      }
    : recentOrder
      ? {
          addressLine1: recentOrder.deliveryAddressLine1,
          addressLine2: recentOrder.deliveryAddressLine2,
          townCity: recentOrder.deliveryTownCity,
          postcode: recentOrder.deliveryPostcode,
        }
      : null;

  return (
    <main className="min-h-[80vh] bg-[#FAF7F2]">
      <AccountDashboard
        user={{
          id: user.id,
          email: user.email,
          firstName,
          lastName,
          phone,
        }}
        stats={stats}
        recentOrder={recentOrder}
        savedAddress={savedAddress}
        ordersError={ordersError}
      />
    </main>
  );
}
