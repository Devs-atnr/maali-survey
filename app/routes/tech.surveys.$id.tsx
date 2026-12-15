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
    <section>
      <p>
        <Link to="/tech" className="maali-button-secondary">
          My visits
        </Link>
      </p>
      <h1>{survey.reference}</h1>
      <SurveyEditor survey={survey} result={result} />
    </section>
  );
}
