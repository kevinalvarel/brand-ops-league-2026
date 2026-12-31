"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import {
  ThinkingSteps,
  type ThinkingStep,
} from "@/components/features/thinking-step";
import { EASE_OUT } from "@/components/ui/image-generation-utils/ease";
import { cn } from "@/lib/utils";

interface AgentThinkingSwitchProps {
  active: boolean;
  steps: ThinkingStep[];
  title: string;
  children: ReactNode;
  className?: string;
  thinkingClassName?: string;
}

/**
 * Smoothly animates out the input form while the AI agent is thinking,
 * then animates the form back in once the request completes.
 */
export function AgentThinkingSwitch({
  active,
  steps,
  title,
  children,
  className,
  thinkingClassName,
}: AgentThinkingSwitchProps) {
  const reduce = useReducedMotion() ?? false;

  const transition = reduce
    ? { duration: 0 }
    : { duration: 0.24, ease: EASE_OUT };

  return (
    <div className={cn("w-full", className)}>
      <AnimatePresence initial={false} mode="wait">
        {active ? (
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            key="agent-thinking"
            transition={transition}
          >
            <ThinkingSteps
              active
              className={cn("max-w-full", thinkingClassName)}
              steps={steps}
              title={title}
            />
          </motion.div>
        ) : (
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            key="agent-input"
            transition={transition}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

