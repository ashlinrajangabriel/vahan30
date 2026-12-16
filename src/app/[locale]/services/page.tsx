import { ServiceDirectory } from "../../../components/service-directory.tsx";

export default async function Services({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { locale } = await params;
  return <ServiceDirectory locale={locale} category={(await searchParams).category} basePath={`/${locale}/services`} />;
}
