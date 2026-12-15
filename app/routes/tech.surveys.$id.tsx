import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useActionData, useLoaderData } from "react-router";
import { SurveyEditor } from "../components/survey-editor";
import { requireTechnician } from "../services/auth/technician.server";
import {
  applySurveyEdit,
  loadSurveyForActor,
  runEditorAction,
  surveyEditorView,
} from "../services/survey/editor.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { actor } = await requireTechnician(request);
  const survey = await loadSurveyForActor(actor, params.id || "");
  return { survey: await surveyEditorView(survey, actor) };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { actor } = await requireTechnician(request);
  const form = await request.formData();
  return runEditorAction(() => applySurveyEdit(actor, params.id || "", form));
};

export default function TechnicianSurvey() {
  const { survey } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  return (
    <>
      <div>
        <Link to="/tech" className="maali-button-plain">
          ← My visits
        </Link>
      </div>
      <SurveyEditor survey={survey} result={result} />
    </>
  );
}
