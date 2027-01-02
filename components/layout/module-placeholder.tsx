import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function ModulePlaceholder({
  title,
  stage,
  description,
  brandName,
  plannedItems,
}: {
  title: string;
  stage: string;
  description: string;
  brandName: string | null;
  plannedItems: string[];
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{title}</CardTitle>
            <Badge variant="outline">{stage}</Badge>
          </div>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {brandName ? (
            <p className="text-muted-foreground text-sm">
              Brand aktif:{" "}
              <span className="text-foreground font-medium">{brandName}</span>
            </p>
          ) : null}
          <div className="space-y-2">
            <p className="text-sm font-medium">Rencana ruang lingkup modul:</p>
            <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
              {plannedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </CardContent>
        <CardFooter>
          <Button
            nativeButton={false}
            render={<Link href="/dashboard" />}
            variant="outline"
          >
            Kembali ke Dashboard
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

