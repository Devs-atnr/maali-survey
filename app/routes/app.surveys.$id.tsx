import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useActionData, useLoaderData } from "react-router";
import { SurveyEditor } from "../components/survey-editor";
import { requireAdmin } from "../services/auth/admin-context.server";
import {
  applySurveyEdit,
  loadSurveyForActor,
  runEditorAction,
  surveyEditorView,
  type EditorActor,
} from "../services/survey/editor.server";
import { listFilterOptions } from "../services/survey/survey.server";

export { headers } from "../shopify-boundary";

function actorFrom(staff: { id: string; shopId: string; role: EditorActor["role"]; name: string }) {
  return { id: staff.id, shopId: staff.shopId, role: staff.role, name: staff.name };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { staff } = await requireAdmin(request);
  const actor = actorFrom(staff);
  const survey = await loadSurveyForActor(actor, params.id || "");
  const [view, options] = await Promise.all([
    surveyEditorView(survey, actor),
    listFilterOptions(staff.shopId),
  ]);
  return {
    survey: view,
    technicians: options.technicians,
    notice: new URL(request.url).searchParams.get("notice"),
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { staff } = await requireAdmin(request);
  const form = await request.formData();
  return runEditorAction(() => applySurveyEdit(actorFrom(staff), params.id || "", form));
};

export default function SurveyDetailPage() {
  const { survey, technicians, notice } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();

  return (
    <s-page heading={survey.reference}>
      <s-section>
        <p className="maali-actions">
          <Link className="maali-button-secondary" to="/app/surveys">
            All surveys
          </Link>
        </p>
        {notice ? <p className="maali-warning">{notice}</p> : null}
        <SurveyEditor survey={survey} result={result} technicians={technicians} />
      </s-section>
    </s-page>
  );
}
