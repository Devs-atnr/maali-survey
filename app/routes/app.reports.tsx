import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { Badge, Banner, EmptyState } from "../components/ui";
import prisma from "../db.server";
import { requireAdmin } from "../services/auth/admin-context.server";

export { headers } from "../shopify-boundary";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop } = await requireAdmin(request);
  const versions = await prisma.surveyVersion.findMany({
    where: { survey: { shopId: shop.id } },
    include: {
      survey: {
        select: { id: true, reference: true, visitDate: true, customer: { select: { name: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return {
    versions: versions.map((version) => ({
      id: version.id,
      surveyId: version.survey.id,
      reference: version.survey.reference,
      customer: version.survey.customer.name,
      visitDate: version.survey.visitDate.toISOString().slice(0, 10),
      versionNumber: version.versionNumber,
      hasPdf: Boolean(version.pdfStorageKey),
      createdAt: version.createdAt.toISOString(),
    })),
  };
};

export default function ReportsPage() {
  const { versions } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Reports">
      <div className="maali-stack">
        <Banner tone="info">
          Every published survey is saved as a version that can’t be changed. PDF generation in
          the MAALI report layout isn’t built yet, so the PDF column will stay “Not generated”
          until then.
        </Banner>
        <section className="maali-card maali-card-flush">
          <header>
            <h2>Published versions</h2>
            <span className="maali-note">{versions.length} total</span>
          </header>
          {versions.length === 0 ? (
            <EmptyState title="No published reports yet">
              Publish an approved survey to create its first report version.
            </EmptyState>
          ) : (
            <div className="maali-table-wrap">
              <table className="maali-table">
                <thead>
                  <tr>
                    <th>Survey</th>
                    <th>Visit date</th>
                    <th>Version</th>
                    <th>Published</th>
                    <th>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((version) => (
                    <tr key={version.id}>
                      <td>
                        <Link className="maali-cell-main" to={`/app/surveys/${version.surveyId}`}>
                          {version.reference}
                        </Link>
                        <span className="maali-cell-sub">{version.customer}</span>
                      </td>
                      <td>{version.visitDate}</td>
                      <td>
                        <Badge tone="blue">v{version.versionNumber}</Badge>
                      </td>
                      <td>{new Date(version.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                      <td>
                        <Badge tone={version.hasPdf ? "green" : "gray"}>{version.hasPdf ? "Ready" : "Not generated"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </s-page>
  );
}
