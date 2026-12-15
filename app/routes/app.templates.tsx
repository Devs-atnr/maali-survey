import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { ActionResult, Badge, EmptyState } from "../components/ui";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  applyTemplateAction,
  listTemplates,
  TemplateError,
} from "../services/checklist/templates.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const templates = await listTemplates(shop.id);
  return {
    templates: templates.map((template) => ({
      id: template.id,
      name: template.name,
      isDefault: template.isDefault,
      items: template.items.map((item) => ({ id: item.id, name: item.name, active: item.active })),
    })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, staff } = await requireAdmin(request);
  try {
    const message = await applyTemplateAction({
      shopId: shop.id,
      actorId: staff.id,
      form: await request.formData(),
    });
    return { message };
  } catch (error) {
    if (error instanceof TemplateError) return { error: error.message };
    throw error;
  }
};

function Hidden({ intent, templateId, itemId }: { intent: string; templateId: string; itemId?: string }) {
  return (
    <>
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="templateId" value={templateId} />
      {itemId ? <input type="hidden" name="itemId" value={itemId} /> : null}
    </>
  );
}

export default function TemplatesPage() {
  const { templates } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading="Checklist templates">
      <div className="maali-stack">
        <p className="maali-lead">
          New surveys copy the active items from the chosen template. Editing a template
          never changes surveys that already exist.
        </p>
        <ActionResult result={result} />

        {templates.length === 0 ? (
          <section className="maali-card">
            <EmptyState title="No templates yet">
              Create one below. Surveys use it as their starting checklist.
            </EmptyState>
          </section>
        ) : null}

        {templates.map((template) => {
          const activeCount = template.items.filter((item) => item.active).length;
          return (
            <section className="maali-card maali-card-flush" key={template.id}>
              <header>
                <div className="maali-row" style={{ gap: 8 }}>
                  <h2>{template.name}</h2>
                  {template.isDefault ? <Badge tone="success">Default</Badge> : null}
                  <Badge>
                    {activeCount} active item{activeCount === 1 ? "" : "s"}
                  </Badge>
                </div>
                {!template.isDefault ? (
                  <div className="maali-actions">
                    <Form method="post">
                      <Hidden intent="set_default" templateId={template.id} />
                      <button type="submit" className="maali-button-secondary">
                        Make default
                      </button>
                    </Form>
                    <Form
                      method="post"
                      onSubmit={(event) => {
                        if (!confirm(`Delete template "${template.name}"?`)) event.preventDefault();
                      }}
                    >
                      <Hidden intent="delete" templateId={template.id} />
                      <button type="submit" className="maali-button-danger">
                        Delete
                      </button>
                    </Form>
                  </div>
                ) : null}
              </header>
              <div className="maali-card-body maali-stack">
                <ul className="maali-reorder">
                  {template.items.map((item, index) => (
                    <li key={item.id} data-inactive={item.active ? undefined : "true"}>
                      <span className="maali-reorder-index">{index + 1}</span>
                      <Form method="post" className="maali-inline-form" key={`${item.id}-${item.name}`} style={{ flex: 1 }}>
                        <Hidden intent="rename_item" templateId={template.id} itemId={item.id} />
                        <input name="name" defaultValue={item.name} required aria-label="Item name" style={{ flex: 1 }} />
                        <button type="submit" className="maali-button-plain">
                          Save
                        </button>
                      </Form>
                      {item.active ? null : <Badge>Inactive</Badge>}
                      <Form method="post" className="maali-actions">
                        <Hidden intent="move_item" templateId={template.id} itemId={item.id} />
                        <button
                          type="submit"
                          name="direction"
                          value="up"
                          className="maali-button-secondary"
                          disabled={index === 0}
                          aria-label={`Move ${item.name} up`}
                        >
                          ↑
                        </button>
                        <button
                          type="submit"
                          name="direction"
                          value="down"
                          className="maali-button-secondary"
                          disabled={index === template.items.length - 1}
                          aria-label={`Move ${item.name} down`}
                        >
                          ↓
                        </button>
                      </Form>
                      <Form method="post">
                        <Hidden intent="toggle_item" templateId={template.id} itemId={item.id} />
                        <button type="submit" className="maali-button-plain">
                          {item.active ? "Deactivate" : "Activate"}
                        </button>
                      </Form>
                    </li>
                  ))}
                </ul>
                <Form method="post" className="maali-inline-form" key={`add-${template.items.length}`}>
                  <Hidden intent="add_item" templateId={template.id} />
                  <input name="name" required aria-label="New checklist item" placeholder="New checklist item" style={{ flex: "1 1 240px" }} />
                  <button type="submit" className="maali-button-secondary">
                    Add item
                  </button>
                </Form>
                <details>
                  <summary className="maali-button-plain">Rename template</summary>
                  <Form method="post" className="maali-inline-form" key={`name-${template.name}`}>
                    <Hidden intent="rename" templateId={template.id} />
                    <input name="name" defaultValue={template.name} required aria-label="Template name" style={{ flex: "1 1 240px" }} />
                    <button type="submit" className="maali-button-secondary">
                      Save name
                    </button>
                  </Form>
                </details>
              </div>
            </section>
          );
        })}

        <section className="maali-card">
          <h2>New template</h2>
          <Form method="post" className="maali-inline-form" key={`new-${templates.length}`}>
            <input type="hidden" name="intent" value="create" />
            <label>
              Name
              <input name="name" required />
            </label>
            <label>
              Copy items from
              <select name="copyFromId" defaultValue="">
                <option value="">Start empty</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="maali-button">
              Create template
            </button>
          </Form>
        </section>
      </div>
    </s-page>
  );
}
