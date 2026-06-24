// Quote a shipment from Batna (5) to Alger Centre (commune 1601 in wilaya 16).
// Run with YALIDINE_API_ID and YALIDINE_API_TOKEN set in the environment.

import { Yalidine } from "@syscli/yalidine";

const yal = new Yalidine({
  id: process.env.YALIDINE_API_ID!,
  token: process.env.YALIDINE_API_TOKEN!,
});

async function main(): Promise<void> {
  const fees = await yal.fees.get({ from: 5, to: 16 });

  const quote = fees.quote(1601, {
    weight: 7,
    dimensions: { w: 40, h: 30, l: 50 },
    declaredValue: 12000,
    price: 12000,
    stopdesk: true,
    insurance: true,
  });

  console.log(`Delivery:   ${quote.delivery} DA`);
  console.log(`Overweight: ${quote.overweight} DA`);
  console.log(`COD:        ${quote.cod} DA`);
  console.log(`Insurance:  ${quote.insurance} DA`);
  console.log(`Total:      ${quote.total} DA`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
