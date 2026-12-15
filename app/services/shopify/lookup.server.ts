type AdminClient = {
  graphql: (
    query: string,
    options?: { variables?: Record<string, unknown> },
  ) => Promise<Response>;
};

export type ShopifyParty = {
  shopifyCustomerId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  shopifyOrderId: string | null;
  orderNumber: string | null;
};

function customerGid(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("gid://")) return trimmed;
  if (/^\d+$/.test(trimmed)) return `gid://shopify/Customer/${trimmed}`;
  return trimmed;
}

function addressText(formatted: string[] | null | undefined) {
  return formatted?.filter(Boolean).join(", ") || null;
}

export async function lookupShopifyParty(
  admin: AdminClient,
  input: { customerId?: string; orderNumber?: string },
): Promise<{ party: ShopifyParty | null; warning: string | null }> {
  const empty: ShopifyParty = {
    shopifyCustomerId: null,
    name: null,
    email: null,
    phone: null,
    address: null,
    shopifyOrderId: null,
    orderNumber: input.orderNumber?.trim() || null,
  };

  try {
    if (input.orderNumber?.trim()) {
      const response = await admin.graphql(
        `#graphql
          query MaaliOrderLookup($query: String!) {
            orders(first: 1, query: $query) {
              edges {
                node {
                  id
                  name
                  customer {
                    id
                    displayName
                    defaultEmailAddress { emailAddress }
                    defaultPhoneNumber { phoneNumber }
                    defaultAddress { formatted }
                  }
                }
              }
            }
          }`,
        { variables: { query: `name:${input.orderNumber.trim()}` } },
      );
      const json = (await response.json()) as {
        data?: {
          orders?: {
            edges: Array<{
              node: {
                id: string;
                name: string;
                customer: {
                  id: string;
                  displayName: string;
                  defaultEmailAddress: { emailAddress: string } | null;
                  defaultPhoneNumber: { phoneNumber: string } | null;
                  defaultAddress: { formatted: string[] } | null;
                } | null;
              };
            }>;
          };
        };
        errors?: Array<{ message: string }>;
      };
      if (json.errors?.length) {
        return {
          party: null,
          warning: json.errors.map((error) => error.message).join(" "),
        };
      }
      const order = json.data?.orders?.edges[0]?.node;
      if (!order) {
        return { party: null, warning: "No Shopify order matched that number." };
      }
      return {
        party: {
          shopifyCustomerId: order.customer?.id ?? null,
          name: order.customer?.displayName ?? null,
          email: order.customer?.defaultEmailAddress?.emailAddress ?? null,
          phone: order.customer?.defaultPhoneNumber?.phoneNumber ?? null,
          address: addressText(order.customer?.defaultAddress?.formatted),
          shopifyOrderId: order.id,
          orderNumber: order.name,
        },
        warning: null,
      };
    }

    if (input.customerId?.trim()) {
      const response = await admin.graphql(
        `#graphql
          query MaaliCustomerLookup($id: ID!) {
            customer(id: $id) {
              id
              displayName
              defaultEmailAddress { emailAddress }
              defaultPhoneNumber { phoneNumber }
              defaultAddress { formatted }
            }
          }`,
        { variables: { id: customerGid(input.customerId) } },
      );
      const json = (await response.json()) as {
        data?: {
          customer: {
            id: string;
            displayName: string;
            defaultEmailAddress: { emailAddress: string } | null;
            defaultPhoneNumber: { phoneNumber: string } | null;
            defaultAddress: { formatted: string[] } | null;
          } | null;
        };
        errors?: Array<{ message: string }>;
      };
      if (json.errors?.length) {
        return {
          party: null,
          warning: json.errors.map((error) => error.message).join(" "),
        };
      }
      const customer = json.data?.customer;
      if (!customer) {
        return { party: null, warning: "No Shopify customer matched that ID." };
      }
      return {
        party: {
          ...empty,
          shopifyCustomerId: customer.id,
          name: customer.displayName,
          email: customer.defaultEmailAddress?.emailAddress ?? null,
          phone: customer.defaultPhoneNumber?.phoneNumber ?? null,
          address: addressText(customer.defaultAddress?.formatted),
        },
        warning: null,
      };
    }
  } catch (error) {
    return {
      party: null,
      warning:
        error instanceof Error
          ? error.message
          : "Shopify lookup failed. You can still save the survey manually.",
    };
  }

  return { party: empty, warning: null };
}
