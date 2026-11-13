import {
  FileItem,
  KraReconciliationSummary,
  MonthProject,
  ProjectPipelineEvent,
  ProjectPipelineListener,
  ProjectPipelineStage,
  ProjectPipelineState,
  ProjectValidationSummary,
  ReconciliationIssue,
} from "@/types";
import { isPdfInvoiceFile } from "@/lib/utils/file-format";
import { detectIncompletePipelineWork } from "./pipeline-recovery";

export interface PipelineExecutionHooks {
  clientId: string;
  monthProjectId: string;
  userId: string;
  fetchFiles: () => Promise<FileItem[]>;
  fetchProject: () => Promise<MonthProject | null>;
  extractSingleFile: (file: FileItem) => Promise<FileItem>;
  validateProjectFiles: (
    onFileUpdated?: (file: FileItem) => void
  ) => Promise<{
    summary: ProjectValidationSummary;
    updatedFiles: FileItem[];
    issues: ReconciliationIssue[];
  }>;
  reconcileProject: () => Promise<{
    issues: ReconciliationIssue[];
    reconciliationSummary: KraReconciliationSummary | null;
    validationSummary?: ProjectValidationSummary;
  }>;
  persistProjectStage?: (stage: ProjectPipelineStage) => Promise<void>;
}

interface ActiveRunEntry {
  key: string;
  state: ProjectPipelineState;
  promise: Promise<void> | null;
  rerunRequested: boolean;
  activeExtractingIds: Set<string>;
  activeValidatingIds: Set<string>;
  listeners: Set<ProjectPipelineListener>;
  lastEvent?: ProjectPipelineEvent;
}

/**
 * Coordinates background execution of the 3-stage project pipeline
 * (Extraction -> Validation -> KRA Reconciliation) so that:
 * 1. Navigating away from a project page never aborts in-flight work.
 * 2. Returning to a project page immediately re-attaches listeners to live updates.
 * 3. Incomplete steps (pending/interrupted extraction, unvalidated PDFs, or
 *    unreconciled KRA workbooks) automatically trigger and run to completion.
 * 4. Mid-run file uploads set `rerunRequested = true` so newly added files are
 *    picked up seamlessly without duplicate concurrent workers.
 */
export class ProjectPipelineRunner {
  private entries = new Map<string, ActiveRunEntry>();

  static buildKey(userId: string, clientId: string, monthProjectId: string): string {
    return `${userId}:${clientId}:${monthProjectId}`;
  }

  private getOrCreateEntry(
    userId: string,
    clientId: string,
    monthProjectId: string
  ): ActiveRunEntry {
    const key = ProjectPipelineRunner.buildKey(userId, clientId, monthProjectId);
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        key,
        state: {
          clientId,
          monthProjectId,
          stage: "idle",
          isRunning: false,
          completedExtractions: 0,
          totalExtractions: 0,
          completedValidations: 0,
          totalValidations: 0,
          updatedAt: new Date().toISOString(),
        },
        promise: null,
        rerunRequested: false,
        activeExtractingIds: new Set<string>(),
        activeValidatingIds: new Set<string>(),
        listeners: new Set<ProjectPipelineListener>(),
      };
      this.entries.set(key, entry);
    }
    return entry;
  }

  getState(
    userId: string,
    clientId: string,
    monthProjectId: string
  ): ProjectPipelineState {
    return {
      ...this.getOrCreateEntry(userId, clientId, monthProjectId).state,
    };
  }

  isRunning(userId: string, clientId: string, monthProjectId: string): boolean {
    const key = ProjectPipelineRunner.buildKey(userId, clientId, monthProjectId);
    return Boolean(this.entries.get(key)?.state.isRunning);
  }

  subscribe(
    userId: string,
    clientId: string,
    monthProjectId: string,
    listener: ProjectPipelineListener
  ): () => void {
    const entry = this.getOrCreateEntry(userId, clientId, monthProjectId);
    entry.listeners.add(listener);

    // Immediately emit latest snapshot so remounting pages sync right away
    if (entry.lastEvent) {
      try {
        listener(entry.lastEvent);
      } catch {
        // Ignore subscriber error
      }
    } else {
      try {
        listener({ state: { ...entry.state } });
      } catch {
        // Ignore subscriber error
      }
    }

    return () => {
      entry.listeners.delete(listener);
    };
  }

  private emit(
    entry: ActiveRunEntry,
    patch: Partial<ProjectPipelineState>,
    payload?: Omit<ProjectPipelineEvent, "state">
  ): void {
    entry.state = {
      ...entry.state,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const event: ProjectPipelineEvent = {
      state: { ...entry.state },
      ...payload,
    };
    entry.lastEvent = event;
    for (const listener of entry.listeners) {
      try {
        listener(event);
      } catch {
        // Never allow a UI listener error to break the background pipeline
      }
    }
  }

  /**
   * Starts or attaches to the background pipeline for a project.
   * If a run is already active, registers `onFileUpdated` for the duration of this
   * call, requests a follow-up check pass (`rerunRequested = true`), and returns
   * the active promise.
   */
  async ensureRunning(
    hooks: PipelineExecutionHooks,
    onFileUpdated?: (file: FileItem) => void
  ): Promise<void> {
    const entry = this.getOrCreateEntry(
      hooks.userId,
      hooks.clientId,
      hooks.monthProjectId
    );

    let tempUnsubscribe: (() => void) | null = null;
    if (onFileUpdated) {
      tempUnsubscribe = this.subscribe(
        hooks.userId,
        hooks.clientId,
        hooks.monthProjectId,
        (evt) => {
          if (evt.updatedFile) {
            onFileUpdated(evt.updatedFile);
          }
        }
      );
    }

    if (entry.promise) {
      // Already running in background: flag a re-check pass in case new files landed
      entry.rerunRequested = true;
      try {
        await entry.promise;
      } finally {
        tempUnsubscribe?.();
      }
      return;
    }

    entry.rerunRequested = false;
    const runPromise = this.executeLoop(entry, hooks);
    entry.promise = runPromise;

    try {
      await runPromise;
    } finally {
      if (entry.promise === runPromise) {
        entry.promise = null;
      }
      tempUnsubscribe?.();
    }
  }

  private async executeLoop(
    entry: ActiveRunEntry,
    hooks: PipelineExecutionHooks
  ): Promise<void> {
    try {
      let didAnyWorkInSession = false;

      while (true) {
        entry.rerunRequested = false;

        const [files, project] = await Promise.all([
          hooks.fetchFiles(),
          hooks.fetchProject().catch(() => null),
        ]);

        const pdfFiles = files.filter((f) => isPdfInvoiceFile(f.name, f.mimeType));
        const completedExtractionsCount = pdfFiles.filter(
          (f) => f.extractionStatus === "completed"
        ).length;
        const completedValidationsCount = pdfFiles.filter(
          (f) =>
            f.validationStatus === "passed" || f.validationStatus === "failed"
        ).length;

        const incomplete = detectIncompletePipelineWork(files, project, {
          activeExtractingFileIds: entry.activeExtractingIds,
          activeValidatingIds: entry.activeValidatingIds,
        } as {
          activeExtractingFileIds: ReadonlySet<string>;
          activeValidatingFileIds?: ReadonlySet<string>;
        });

        if (!incomplete.hasIncompleteWork) {
          this.emit(
            entry,
            {
              stage: "completed",
              isRunning: false,
              activeFileId: undefined,
              activeFileName: undefined,
              completedExtractions: completedExtractionsCount,
              totalExtractions: pdfFiles.length,
              completedValidations: completedValidationsCount,
              totalValidations: pdfFiles.length,
              error: undefined,
            },
            { files }
          );
          if (
            didAnyWorkInSession ||
            project?.pipelineStatus === "extracting" ||
            project?.pipelineStatus === "validating" ||
            project?.pipelineStatus === "reconciling"
          ) {
            await hooks.persistProjectStage?.("completed").catch(() => {});
          }
          break;
        }

        didAnyWorkInSession = true;
        let extractedAnyInPass = false;
        let validatedAnyInPass = false;

        // --- STAGE 1: Sequential Document Extraction ---
        if (incomplete.filesToExtract.length > 0) {
          await hooks.persistProjectStage?.("extracting").catch(() => {});

          let doneCount = completedExtractionsCount;
          this.emit(entry, {
            stage: "extracting",
            isRunning: true,
            completedExtractions: doneCount,
            totalExtractions: pdfFiles.length,
            completedValidations: completedValidationsCount,
            totalValidations: pdfFiles.length,
            error: undefined,
          });

          for (const targetPdf of incomplete.filesToExtract) {
            entry.activeExtractingIds.add(targetPdf.id);
            this.emit(entry, {
              stage: "extracting",
              isRunning: true,
              activeFileId: targetPdf.id,
              activeFileName: targetPdf.name,
            });

            try {
              const updatedFile = await hooks.extractSingleFile(targetPdf);
              extractedAnyInPass = true;
              if (updatedFile.extractionStatus === "completed") {
                doneCount += 1;
              }
              this.emit(
                entry,
                {
                  stage: "extracting",
                  isRunning: true,
                  completedExtractions: doneCount,
                  totalExtractions: pdfFiles.length,
                },
                { updatedFile }
              );
            } catch (err) {
              console.error(
                "Background extraction error for document:",
                targetPdf.id,
                err
              );
            } finally {
              entry.activeExtractingIds.delete(targetPdf.id);
            }
          }
        }

        // Re-check files after extraction to determine validation work
        const postExtractFiles = extractedAnyInPass
          ? await hooks.fetchFiles()
          : files;
        const postExtractCheck = detectIncompletePipelineWork(
          postExtractFiles,
          project,
          {
            activeExtractingFileIds: entry.activeExtractingIds,
            activeValidatingFileIds: entry.activeValidatingIds,
          }
        );

        // If new PDFs landed while we were extracting, loop immediately to extract them first
        if (postExtractCheck.filesToExtract.length > 0) {
          const hasUnattemptedPending = postExtractCheck.filesToExtract.some(
            (f) => f.extractionStatus === "pending" || !f.extractionStatus
          );
          if (hasUnattemptedPending) {
            continue;
          }
        }

        // --- STAGE 2: Invoice Validation Pass ---
        if (
          extractedAnyInPass ||
          postExtractCheck.filesToValidate.length > 0
        ) {
          await hooks.persistProjectStage?.("validating").catch(() => {});

          for (const vf of postExtractCheck.filesToValidate) {
            entry.activeValidatingIds.add(vf.id);
          }

          this.emit(entry, {
            stage: "validating",
            isRunning: true,
            activeFileId: undefined,
            activeFileName: undefined,
          });

          try {
            const valResult = await hooks.validateProjectFiles((uf) => {
              this.emit(
                entry,
                {
                  stage: "validating",
                  isRunning: true,
                },
                { updatedFile: uf }
              );
            });
            validatedAnyInPass = true;
            this.emit(
              entry,
              {
                stage: "validating",
                isRunning: true,
                completedValidations: valResult.summary.totalEvaluated,
                totalValidations: pdfFiles.length,
              },
              {
                files: valResult.updatedFiles,
                issues: valResult.issues,
                validationSummary: valResult.summary,
              }
            );
          } catch (err) {
            console.error("Background validation error:", err);
          } finally {
            entry.activeValidatingIds.clear();
          }
        }

        // --- STAGE 3: KRA Normalization & Bidirectional Reconciliation ---
        if (
          extractedAnyInPass ||
          validatedAnyInPass ||
          postExtractCheck.needsReconciliation
        ) {
          await hooks.persistProjectStage?.("reconciling").catch(() => {});
          this.emit(entry, {
            stage: "reconciling",
            isRunning: true,
            activeFileId: undefined,
            activeFileName: undefined,
          });

          try {
            const recResult = await hooks.reconcileProject();
            const latestFiles = await hooks.fetchFiles().catch(() => postExtractFiles);
            // Tentatively mark as completed so detectIncompletePipelineWork doesn't loop on pipelineStatus === 'reconciling'.
            // Final failed/validation checks below will overwrite to failed if extraction still failed.
            await hooks.persistProjectStage?.("completed").catch(() => {});
            this.emit(
              entry,
              {
                stage: "reconciling",
                isRunning: true,
              },
              {
                files: latestFiles,
                issues: recResult.issues,
                reconciliationSummary: recResult.reconciliationSummary,
                validationSummary: recResult.validationSummary,
              }
            );
          } catch (err) {
            console.error("Background reconciliation error:", err);
          }
        }

        // Re-evaluate after reconciliation: if any extraction still failed or pending, loop again
        // instead of falsely marking the project completed at 14/15 extracted.
        const finalFiles = await hooks.fetchFiles().catch(() => postExtractFiles);
        const finalProject = await hooks.fetchProject().catch(() => project);
        const finalCheck = detectIncompletePipelineWork(finalFiles, finalProject, {
          activeExtractingFileIds: entry.activeExtractingIds,
          activeValidatingFileIds: entry.activeValidatingIds,
        });

        // If new PDFs landed while we were validating/reconciling (pending/idle), loop immediately to extract them first.
        // Do NOT loop for failed/extracting here — those will be handled as a failed pipeline stage below
        // to avoid an infinite retry loop for a permanently failing file.
        if (finalCheck.filesToExtract.length > 0) {
          const hasBrandNewPending = finalCheck.filesToExtract.some(
            (f) => f.extractionStatus === "pending" || !f.extractionStatus || f.extractionStatus === "idle"
          );
          if (hasBrandNewPending) {
            continue;
          }
        }

        if (!entry.rerunRequested) {
          const finalPdfs = finalFiles.filter((f) =>
            isPdfInvoiceFile(f.name, f.mimeType)
          );

          // If any PDF is still in failed state after retries, surface pipeline failure
          // rather than pretending it completed at e.g. 14/15. The UI can show pipelneState.stage === 'failed'.
          const anyFailed = finalPdfs.some((f) => f.extractionStatus === "failed");
          if (anyFailed) {
            const firstFailed = finalPdfs.find((f) => f.extractionStatus === "failed");
            await hooks.persistProjectStage?.("failed").catch(() => {});
            this.emit(
              entry,
              {
                stage: "failed",
                isRunning: false,
                activeFileId: undefined,
                activeFileName: undefined,
                completedExtractions: finalPdfs.filter(
                  (f) => f.extractionStatus === "completed"
                ).length,
                totalExtractions: finalPdfs.length,
                completedValidations: finalPdfs.filter(
                  (f) =>
                    f.validationStatus === "passed" ||
                    f.validationStatus === "failed"
                ).length,
                totalValidations: finalPdfs.length,
                error:
                  firstFailed?.extractionError ||
                  "One or more documents failed extraction and will be retried on next load.",
              },
              { files: finalFiles }
            );
            break;
          }

          if (
            finalCheck.filesToValidate.length > 0 ||
            finalCheck.needsReconciliation
          ) {
            // Still needs validation or reconciliation; loop again
            continue;
          }

          await hooks.persistProjectStage?.("completed").catch(() => {});
          this.emit(
            entry,
            {
              stage: "completed",
              isRunning: false,
              activeFileId: undefined,
              activeFileName: undefined,
              completedExtractions: finalPdfs.filter(
                (f) => f.extractionStatus === "completed"
              ).length,
              totalExtractions: finalPdfs.length,
              completedValidations: finalPdfs.filter(
                (f) =>
                  f.validationStatus === "passed" ||
                  f.validationStatus === "failed"
              ).length,
              totalValidations: finalPdfs.length,
              error: undefined,
            },
            { files: finalFiles }
          );
          break;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Pipeline failed";
      await hooks.persistProjectStage?.("failed").catch(() => {});
      this.emit(entry, {
        stage: "failed",
        isRunning: false,
        activeFileId: undefined,
        activeFileName: undefined,
        error: msg,
      });
    }
  }
}

export const defaultProjectPipelineRunner = new ProjectPipelineRunner();
