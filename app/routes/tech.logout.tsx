import type { ActionFunctionArgs } from "react-router";
import { redirect } from "react-router";
import { signOutResponse } from "../services/auth/technician.server";

export const loader = () => redirect("/tech");

export const action = ({ request }: ActionFunctionArgs) => signOutResponse(request);
