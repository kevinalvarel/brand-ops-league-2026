import "@/components/features/landing/landing.css";

import {
  AttributionAndComparison,
  LandingFooter,
} from "@/components/features/landing/attribution-and-comparison";
import { ClaimCheckSimulator } from "@/components/features/landing/claim-check-simulator";
import { GuardrailShowcase } from "@/components/features/landing/guardrail-showcase";
import { HeroScrollStory } from "@/components/features/landing/hero-scroll-story";
import { LandingNav } from "@/components/features/landing/landing-nav";
import { LandingSmoothScroll } from "@/components/features/landing/landing-smooth-scroll";
import { WorkflowModulesSection } from "@/components/features/landing/workflow-modules-section";
import { ThemeProvider } from "@/components/features/theme-provider";

export default function HomePage() {
  return (
    <ThemeProvider>
      <LandingSmoothScroll>
        <div className="brandops-landing min-h-svh">
          <LandingNav />
          <main>
            <HeroScrollStory />
            <ClaimCheckSimulator />
            <WorkflowModulesSection />
            <GuardrailShowcase />
            <AttributionAndComparison />
          </main>
          <LandingFooter />
        </div>
      </LandingSmoothScroll>
    </ThemeProvider>
  );
}
