import GridStockApp from '@/components/GridStockApp';
import { companyForPage } from '@/lib/companyPage';
import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function CompanyTechnicianPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const company = await companyForPage(slug);
  if (!company?.active || !company.config.fieldService) notFound();
  return <GridStockApp company={company} entryRole="tech" />;
}
