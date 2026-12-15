import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const templates = await prisma.checklistTemplate.findMany({
    where: { shopId: shop.id },
    include: { items: { orderBy: { position: "asc" } } },
    orderBy: { createdAt: "asc" },
  });

  return {
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      isDefault: template.isDefault,
      items: template.items.map((item) => ({
        id: item.id,
        name: item.name,
        active: item.active,
        position: item.position + 1,
      })),
    })),
  };
};

export default function TemplatesPage() {
  const { templates } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Checklist templates">
      <s-section>
        <p className="maali-lead">
          New surveys copy the active items from the default template. Changing
          a template later does not rewrite surveys that already exist. Editing
          and reordering templates is part of the next phase.
        </p>
        {templates.map((template) => (
          <div className="maali-section" key={template.id}>
            <h2>
              {template.name}
              {template.isDefault ? " (default)" : ""}
            </h2>
            <ol>
              {template.items.map((item) => (
                <li key={item.id}>
                  {item.name}
                  {item.active ? "" : " (removed from future surveys)"}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </s-section>
    </s-page>
  );
}
