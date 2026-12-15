import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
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
      <s-section>
        <p className="maali-lead">
          New surveys copy the active items from the chosen template (the default
          unless another is picked on Create Survey). Editing a template never
          changes surveys that already exist.
        </p>
        {result?.error ? <p className="maali-error">{result.error}</p> : null}
        {result?.message ? <p className="maali-success">{result.message}</p> : null}

        {templates.map((template) => (
          <div className="maali-section maali-card" key={template.id}>
            <h2>
              {template.name}
              {template.isDefault ? " (default)" : ""}
            </h2>
            <div className="maali-actions">
              <Form method="post" className="maali-filters" key={`name-${template.name}`}>
                <Hidden intent="rename" templateId={template.id} />
                <label>
                  Template name
                  <input name="name" defaultValue={template.name} required />
                </label>
                <button type="submit" className="maali-button-secondary">
                  Rename
                </button>
              </Form>
              {!template.isDefault ? (
                <>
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
                    <button type="submit" className="maali-button-secondary">
                      Delete template
                    </button>
                  </Form>
                </>
              ) : null}
            </div>

            <ul className="maali-reorder">
              {template.items.map((item, index) => (
                <li key={item.id}>
                  <Form method="post" className="maali-actions" key={`${item.id}-${item.name}`}>
                    <Hidden intent="rename_item" templateId={template.id} itemId={item.id} />
                    <input name="name" defaultValue={item.name} required aria-label="Item name" />
                    <button type="submit" className="maali-button-secondary">
                      Save
                    </button>
                  </Form>
                  {item.active ? null : <span className="maali-note">(inactive)</span>}
                  <Form method="post">
                    <Hidden intent="move_item" templateId={template.id} itemId={item.id} />
                    <button type="submit" name="direction" value="up" className="maali-button-secondary" disabled={index === 0}>
                      Up
                    </button>
                    <button type="submit" name="direction" value="down" className="maali-button-secondary" disabled={index === template.items.length - 1}>
                      Down
                    </button>
                  </Form>
                  <Form method="post">
                    <Hidden intent="toggle_item" templateId={template.id} itemId={item.id} />
                    <button type="submit" className="maali-button-secondary">
                      {item.active ? "Deactivate" : "Activate"}
                    </button>
                  </Form>
                </li>
              ))}
            </ul>
            <Form method="post" className="maali-filters" key={`add-${template.items.length}`}>
              <Hidden intent="add_item" templateId={template.id} />
              <label>
                New item
                <input name="name" required />
              </label>
              <button type="submit" className="maali-button-secondary">
                Add item
              </button>
            </Form>
          </div>
        ))}

        <div className="maali-section">
          <h2>New template</h2>
          <Form method="post" className="maali-filters" key={`new-${templates.length}`}>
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
        </div>
      </s-section>
    </s-page>
  );
}
