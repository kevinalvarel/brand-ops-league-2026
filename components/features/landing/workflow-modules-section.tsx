"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WORKFLOW_MODULES } from "./landing-data";

export function WorkflowModulesSection() {
  const [selectedId, setSelectedId] = useState(WORKFLOW_MODULES[0].id);
  const current =
    WORKFLOW_MODULES.find((item) => item.id === selectedId) ??
    WORKFLOW_MODULES[0];

  return (
    <section
      aria-labelledby="modul-title"
      className="landing-scroll-reveal bg-secondary/55 border-border border-y py-14 sm:py-20 lg:py-24"
      id="modul"
    >
      <div className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl space-y-3">
          <h2
            className="landing-serif landing-section-title text-foreground font-normal text-balance"
            id="modul-title"
          >
            Enam langkah kerja dalam satu alur yang rapi.
          </h2>
          <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
            Pilih tiap langkah untuk melihat apa yang dibantu AI dan bagian mana
            yang tetap menunggu keputusan Anda.
          </p>
        </div>

        <div
          aria-label="Enam langkah kerja BrandOps"
          className="mt-8 flex flex-wrap gap-2"
          role="tablist"
        >
          {WORKFLOW_MODULES.map((mod) => {
            const isSelected = mod.id === current.id;
            return (
              <button
                aria-controls={`module-panel-${mod.id}`}
                aria-selected={isSelected}
                className={cn(
                  "min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors",
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-secondary",
                )}
                id={`module-tab-${mod.id}`}
                key={mod.id}
                onClick={() => setSelectedId(mod.id)}
                role="tab"
                type="button"
              >
                {mod.name}
              </button>
            );
          })}
        </div>

        <div
          aria-labelledby={`module-tab-${current.id}`}
          className="bg-card border-border landing-grid mt-6 grid gap-8 rounded-[28px] border p-6 sm:p-8 lg:grid-cols-[1.08fr_0.92fr] lg:p-10"
          id={`module-panel-${current.id}`}
          role="tabpanel"
        >
          <div className="flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <h3 className="landing-serif text-foreground text-3xl font-normal sm:text-4xl">
                {current.name}
              </h3>
              <p className="text-muted-foreground max-w-xl text-sm leading-relaxed sm:text-base">
                {current.description}
              </p>
            </div>

            <div>
              <Button
                className="min-h-11 rounded-xl px-5 text-sm font-medium"
                nativeButton={false}
                render={<Link href={current.href} />}
                variant="outline"
              >
                Buka {current.name}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-muted-foreground text-xs font-medium">
              Yang dikerjakan AI pada tahap ini
            </p>
            <ul className="divide-border border-border divide-y rounded-2xl border">
              {current.tasks.map((task) => (
                <li
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  key={task.name}
                >
                  <span className="text-foreground text-sm font-medium">
                    {task.name}
                  </span>
                  <span
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium",
                      task.requiresApproval
                        ? "bg-[var(--landing-terracotta)]/14 text-[var(--landing-terracotta)]"
                        : "bg-secondary text-muted-foreground",
                    )}
                  >
                    {task.requiresApproval ? "Perlu izin Anda" : "Otomatis"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
