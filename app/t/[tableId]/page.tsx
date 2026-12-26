import { MenuExperience } from "@/components/menu-experience";

type TableMenuPageProps = {
  params: Promise<{ tableId: string }>;
};

export default async function TableMenuPage({ params }: TableMenuPageProps) {
  const { tableId } = await params;
  return <MenuExperience tableId={tableId} />;
}
