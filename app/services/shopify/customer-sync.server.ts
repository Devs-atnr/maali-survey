import prisma from "../../db.server";
import { recordAudit } from "../audit.server";

type AdminClient = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

type CustomerNode = {
  id: string;
  displayName: string;
  defaultEmailAddress: { emailAddress: string } | null;
  defaultPhoneNumber: { phoneNumber: string } | null;
  defaultAddress: { formatted: string[] } | null;
};

const PAGE_SIZE = 250;
const MAX_PAGES = 40;

const CUSTOMERS_QUERY = `#graphql
  query MaaliCustomerSync($first: Int!, $after: String) {
    customers(first: $first, after: $after, sortKey: UPDATED_AT, reverse: true) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        displayName
        defaultEmailAddress { emailAddress }
        defaultPhoneNumber { phoneNumber }
        defaultAddress { formatted }
      }
    }
  }`;

export function syncErrorMessage(error: unknown) {
  const message =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  if (/not approved|protected customer data|access denied/i.test(message)) {
    return "Shopify blocked access to customer details. In the Shopify Dev Dashboard, request Protected customer data access for name, email, phone, and address, release a new version, then try again.";
  }
  return `Shopify customer sync failed: ${message}`;
}

async function fetchPage(admin: AdminClient, after: string | null) {
  const response = await admin.graphql(CUSTOMERS_QUERY, {
    variables: { first: PAGE_SIZE, after },
  });
  const json = (await response.json()) as {
    data?: {
      customers: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: CustomerNode[];
      };
    };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) {
    throw new Error(json.errors.map((error) => error.message).join(" "));
  }
  if (!json.data) throw new Error("Shopify returned no customer data.");
  return json.data.customers;
}

export async function syncShopifyCustomers(input: {
  admin: AdminClient;
  shopId: string;
  actorId: string | null;
}) {
  let after: string | null = null;
  let synced = 0;
  let hasMore = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await fetchPage(input.admin, after);
    await prisma.$transaction(
      result.nodes.map((node) => {
        const contact = {
          name: node.displayName?.trim() || "Unnamed customer",
          email: node.defaultEmailAddress?.emailAddress || null,
          phone: node.defaultPhoneNumber?.phoneNumber || null,
          address: node.defaultAddress?.formatted?.filter(Boolean).join(", ") || null,
        };
        return prisma.customer.upsert({
          where: {
            shopId_shopifyCustomerId: {
              shopId: input.shopId,
              shopifyCustomerId: node.id,
            },
          },
          create: { shopId: input.shopId, shopifyCustomerId: node.id, ...contact },
          update: contact,
        });
      }),
    );
    synced += result.nodes.length;
    hasMore = result.pageInfo.hasNextPage;
    if (!hasMore || !result.pageInfo.endCursor) break;
    after = result.pageInfo.endCursor;
  }

  await recordAudit({
    shopId: input.shopId,
    actorId: input.actorId,
    action: "customers.synced",
    entityType: "Customer",
    entityId: input.shopId,
    metadata: { synced },
  });

  return { synced, truncated: hasMore };
}
