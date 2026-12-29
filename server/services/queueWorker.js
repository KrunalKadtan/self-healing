import {
  dequeueReportId,
  getReport,
  recordDailyUsage,
  updateReport,
} from './reportStore.js';
import { runHealingAgent } from './agentRunner.js';
import { verifyChanges } from './verifier.js';
import { commitFix, getChangedFiles, rollbackClient } from './gitService.js';

let isProcessing = false;

async function processNext() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    while (true) {
      const nextId = await dequeueReportId();
      if (!nextId) break;

      const report = await getReport(nextId);
      if (!report) continue;

      const preExistingOutsidePaths = new Set(
        (await getChangedFiles())
          .map((c) => c.path)
          .filter((p) => !p.startsWith('client/'))
      );

      await updateReport(nextId, {
        status: 'working',
        explanation: 'Agent is inspecting the screenshot and client code...',
      });

      const agentResult = await runHealingAgent(report);

      try {
        await recordDailyUsage(agentResult.usage);
      } catch {
        // Non-fatal usage logging error
      }

      if (!agentResult.ok || agentResult.status !== 'fixed') {
        try {
          await rollbackClient();
        } catch {
          // Best-effort rollback
        }

        await updateReport(nextId, {
          status: 'not_fixed',
          explanation: agentResult.explanation || 'Agent did not produce a fix.',
        });
        continue;
      }

      await updateReport(nextId, {
        status: 'verifying',
        explanation: 'Verifying patch, security rules, build, and tests...',
      });

      const verification = await verifyChanges(agentResult, preExistingOutsidePaths);

      if (!verification.ok) {
        try {
          await rollbackClient();
        } catch {
          // Best-effort rollback
        }

        await updateReport(nextId, {
          status: 'not_fixed',
          explanation: verification.reason,
        });
        continue;
      }

      try {
        const summary = agentResult.explanation || report.note;
        const commitHash = await commitFix(nextId, summary);

        await updateReport(nextId, {
          status: 'fixed',
          explanation: agentResult.explanation || 'Fix verified and committed.',
          commitHash,
          changedFiles: verification.changedFiles,
        });
      } catch (err) {
        try {
          await rollbackClient();
        } catch {
          // Best-effort rollback
        }
        await updateReport(nextId, {
          status: 'not_fixed',
          explanation: `Failed to commit verified fix: ${err.message}`,
        });
      }
    }
  } finally {
    isProcessing = false;
  }
}

export function triggerQueueWorker() {
  void processNext();
}
