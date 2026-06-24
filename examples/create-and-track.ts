// Create a parcel from Batna to Alger, then print its status history.
// Run with YALIDINE_API_ID and YALIDINE_API_TOKEN set in the environment.

import { Yalidine } from "@syscli/yalidine";

const yal = new Yalidine({
  id: process.env.YALIDINE_API_ID!,
  token: process.env.YALIDINE_API_TOKEN!,
});

async function main(): Promise<void> {
  const created = await yal.parcels.create({
    order_id: `ORD-${Date.now()}`,
    from_wilaya_name: "Batna",
    firstname: "Amine",
    familyname: "Khelifi",
    contact_phone: "0661234567",
    address: "12 Rue Didouche Mourad",
    to_commune_name: "Alger Centre",
    to_wilaya_name: "Alger",
    product_list: "Casque audio",
    price: 8500,
    do_insurance: false,
    declared_value: 8500,
    length: 25,
    width: 20,
    height: 15,
    weight: 2,
    freeshipping: false,
    is_stopdesk: false,
    has_exchange: false,
  });

  console.log(`Created ${created.tracking}`);
  console.log(`Quota left today: ${yal.quota.perDay.left}`);

  const history = await yal.histories.get(created.tracking);
  for (const event of history) {
    console.log(`${event.date_status}  ${event.status}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
