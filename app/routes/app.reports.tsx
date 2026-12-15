import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const versions = await prisma.surveyVersion.count({
    where: { survey: { shopId: shop.id } },
  });
  return { versions };
};

export default function ReportsPage() {
  const { versions } = useLoaderData<typeof loader>();

  return (
    <s-page heading="PDF reports">
      <s-section>
        <p className="maali-lead">
          Stored report versions: {versions}. PDF generation has not been built
          yet. A submitted survey will create an immutable version and a PDF in
          a later phase. Nothing here is a sample report.
        </p>
      </s-section>
    </s-page>
  );
}
