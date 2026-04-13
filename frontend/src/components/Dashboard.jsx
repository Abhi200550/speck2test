import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { PlayCircle, FileText, Bug, CheckCircle2, AlertTriangle, Download, Code2, Database, UploadCloud } from "lucide-react";
import { motion } from "framer-motion";
import ScenarioToggle from './ScenarioToggle';
import TraceabilityMatrix from './TraceabilityMatrix';
import GroomingReport from './GroomingReport';
import QAChatbot from './QAChatbot';
import TestDataGenerator from './TestDataGenerator';
import DocsGenerator from './DocsGenerator';
import VisualAudit from './VisualAudit';
import RegressionEngine from './RegressionEngine';
import { generateScenarios, syncToJira, reportBug, exportTests, uploadPrdFile, comparePrd, waitForBackend } from '../lib/api';

/** Starter PRD so "Analyze" works on first open (textarea was empty → button stayed disabled). */
const DEFAULT_SAMPLE_PRD = `Description
The system should allow registered users to log into their account using email and password.

Functional Requirements:
1. User must be able to enter a valid email and password.
2. System should validate email format.
3. If credentials are correct, user should be redirected to dashboard.
4. If credentials are incorrect, show error message "Invalid credentials".`;

const Dashboard = () => {
    const [sourceType, setSourceType] = useState('text');
    const [sourceData, setSourceData] = useState(DEFAULT_SAMPLE_PRD);
    const [fileToUpload, setFileToUpload] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);

    const [scenarios, setScenarios] = useState([]);
    const [traceability, setTraceability] = useState([]);
    const [groomingReport, setGroomingReport] = useState(null);

    const [filterType, setFilterType] = useState('all');
    const [isSmokeTestOnly, setIsSmokeTestOnly] = useState(false);
    const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
    const [updateAnalysis, setUpdateAnalysis] = useState('');
    /** 'unknown' | 'ok' | 'error' — surface clear steps when FastAPI is not running */
    const [backendStatus, setBackendStatus] = useState('unknown');
    const [isRecheckingBackend, setIsRecheckingBackend] = useState(false);
    const prdTextareaRef = useRef(null);
    const ingestionCardRef = useRef(null);
    /** Short message after "Apply AI Suggestion" (success or why PRD was not modified) */
    const [patchFeedback, setPatchFeedback] = useState(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                await waitForBackend({ attempts: 12, intervalMs: 500 });
                if (!cancelled) setBackendStatus('ok');
            } catch {
                if (!cancelled) setBackendStatus('error');
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const handleGenerate = async () => {
        if (!sourceData.trim()) return;
        setIsGenerating(true);
        setGroomingReport(null);
        setScenarios([]);
        setTraceability([]);
        try {
            await waitForBackend({ attempts: 4, intervalMs: 400 });
            const res = await generateScenarios(sourceType, sourceData);
            setBackendStatus('ok');
            setGroomingReport(res.grooming_report || null);
            setScenarios(res.scenarios || []);
            setTraceability(res.traceability || []);
        } catch (error) {
            console.error(error);
            setBackendStatus('error');
            fallbackMockData();
        } finally {
            setIsGenerating(false);
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (file) setFileToUpload(file);
    };

    const handleGenerateFromFile = async () => {
        if (!fileToUpload) return;
        setIsGenerating(true);
        setGroomingReport(null);
        setScenarios([]);
        setTraceability([]);
        try {
            await waitForBackend({ attempts: 4, intervalMs: 400 });
            const res = await uploadPrdFile(fileToUpload);
            setBackendStatus('ok');
            setGroomingReport(res.grooming_report || null);
            setScenarios(res.scenarios || []);
            setTraceability(res.traceability || []);
        } catch (error) {
            console.error(error);
            setBackendStatus('error');
            fallbackMockData();
        } finally {
            setIsGenerating(false);
        }
    };

    const fallbackMockData = () => {
        // Do not inject fake login/JWT scenarios — that hid real API failures and looked like a "stuck" AI.
        setGroomingReport({
            is_ready_for_testing: false,
            overall_score: 0,
            issues: [{
                issue_type: "missing_detail",
                description: "Could not reach the backend or the request failed.",
                suggestion: "Start the API on port 8001 (run backend/start_backend.cmd), open http://127.0.0.1:8001/health, restart npm run dev, then retry.",
            }],
        });
        setScenarios([]);
        setTraceability([]);
    };

    const handleRecheckBackend = async () => {
        setIsRecheckingBackend(true);
        try {
            await waitForBackend({ attempts: 10, intervalMs: 500 });
            setBackendStatus('ok');
        } catch {
            setBackendStatus('error');
        } finally {
            setIsRecheckingBackend(false);
        }
    };

    const handleCheckUpdates = async () => {
        if (!sourceData.trim() || scenarios.length === 0) return;
        setIsCheckingUpdates(true);
        setUpdateAnalysis('');
        try {
            // Simulated older PRD for demo if actual history isn't saved, 
            // but normally we'd compare saved PRD vs new text.
            const oldPrd = "Old requirements version...";
            const res = await comparePrd(oldPrd, sourceData, scenarios);
            setUpdateAnalysis(res.analysis);
            // Optionally highlight impacted scenarios here
        } catch (error) {
            console.error(error);
            setUpdateAnalysis("Mock Analysis: The Diff Engine noticed that the timeout requirement was updated. Test Case #1 needs to be modified.");
        }
        setIsCheckingUpdates(false);
    };

    const handleApplySuggestion = useCallback((issue) => {
        const suggestion = (issue?.suggestion ?? '').trim();
        const description = (issue?.description ?? '').trim();
        const issueType = (issue?.issue_type ?? 'note').replace(/_/g, ' ');

        if (!suggestion) {
            setPatchFeedback({ variant: 'warning', text: 'This issue has no suggestion text to apply.' });
            return;
        }

        // These are setup hints, not PRD requirements — don't paste into the document.
        const isEnvOrBackendHint =
            /\bOPENAI_API_KEY\b|\bGEMINI_API_KEY\b|\b\.env\b|uvicorn|localhost:8001|localhost:8000|backend\//i.test(
                suggestion + ' ' + description
            );

        if (isEnvOrBackendHint) {
            setSourceType('text');
            setPatchFeedback({
                variant: 'info',
                text: 'That item is about backend setup, not PRD wording. Add OPENAI_API_KEY (or GEMINI_API_KEY) to backend/.env, restart the API, then run Analyze again.',
            });
            setTimeout(() => {
                prdTextareaRef.current?.focus();
                ingestionCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 0);
            return;
        }

        const header = `### [AI suggestion — ${issueType}]`;
        const body = [description && `Context: ${description}`, suggestion].filter(Boolean).join('\n');
        const block = `${header}\n${body}`;

        setSourceType('text');
        setSourceData((prev) => {
            const base = (prev ?? '').trimEnd();
            return base ? `${base}\n\n${block}` : block;
        });

        setPatchFeedback({
            variant: 'success',
            text: 'Suggestion appended to your PRD under Raw Text. Review it, then click Analyze again if you want new test cases.',
        });

        // TabsContent for "text" mounts after state update; wait a tick so ref exists.
        setTimeout(() => {
            ingestionCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const el = prdTextareaRef.current;
            if (el) {
                el.focus();
                const len = el.value.length;
                try {
                    el.setSelectionRange(len, len);
                } catch {
                    /* ignore */
                }
            }
        }, 80);
    }, []);

    const handleSyncJira = async () => alert("Syncing to Jira / Xray...");
    const handleExport = async () => alert("Exporting Self-Healing Playwright Scripts...");

    let filteredScenarios = scenarios.filter(s => {
        if (filterType === 'all') return true;
        if (filterType === 'negative') return s.type === 'negative' || (s.type === 'bva' && s.isNegative);
        return s.type === filterType;
    });

    if (isSmokeTestOnly) {
        filteredScenarios = filteredScenarios.filter(s => s.smoke_test);
    }

    const getRiskColor = (risk) => {
        if (risk === 'P0') return "bg-red-600 hover:bg-red-700 text-white shadow-sm ring-1 ring-red-700";
        if (risk === 'P1') return "bg-orange-500 hover:bg-orange-600 text-white";
        if (risk === 'P2') return "bg-amber-400 hover:bg-amber-500 text-amber-950";
        return "bg-slate-200 hover:bg-slate-300 text-slate-800";
    };

    const getTypeBadge = (type) => {
        if (type === 'api') return <Badge variant="outline" className="border-purple-600 text-purple-700"><Code2 className="w-3 h-3 mr-1" /> API Config</Badge>;
        if (type === 'accessibility') return <Badge variant="outline" className="border-emerald-600 text-emerald-700">WCAG 2.2</Badge>;
        if (type === 'positive') return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-200">Positive</Badge>;
        if (type === 'negative') return <Badge variant="destructive">Negative</Badge>;
        if (type === 'bva') return <Badge variant="outline" className="border-amber-500 text-amber-600">BVA Limit</Badge>;
        return <Badge variant="secondary" className="capitalize">{type}</Badge>;
    };

    return (
        <div className="container mx-auto p-6 max-w-7xl">
            {backendStatus === 'error' && (
                <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                    <p className="font-semibold">Backend API is not reachable</p>
                    <p className="mt-1 text-red-800">
                        Start FastAPI on port <code className="rounded bg-red-100 px-1">8001</code> (avoids conflicts with other apps on 8000), then refresh this page.
                        Double-click <code className="rounded bg-red-100 px-1">backend/start_backend.cmd</code> or run:
                    </p>
                    <pre className="mt-2 overflow-x-auto rounded bg-red-100/80 p-2 text-xs text-red-950">
{`cd backend
uvicorn main:app --reload --host 127.0.0.1 --port 8001`}
                    </pre>
                    <p className="mt-2 text-red-800">
                        Windows shortcut: double-click <code className="rounded bg-red-100 px-1">backend/start_backend.cmd</code> in your project folder.
                    </p>
                    <p className="mt-2 text-red-800">
                        Ensure <code className="rounded bg-red-100 px-1">OPENAI_API_KEY</code> is set in <code className="rounded bg-red-100 px-1">backend/.env</code> for AI-generated test cases.
                    </p>
                    <p className="mt-2 text-red-800">
                        Easiest: from the <code className="rounded bg-red-100 px-1">frontend</code> folder run <code className="rounded bg-red-100 px-1">npm install</code> once, then{' '}
                        <code className="rounded bg-red-100 px-1">npm run dev:stack</code> to start API + UI together.
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3 border-red-300 text-red-900 hover:bg-red-100"
                        disabled={isRecheckingBackend}
                        onClick={handleRecheckBackend}
                    >
                        {isRecheckingBackend ? 'Checking…' : 'Retry connection'}
                    </Button>
                </div>
            )}
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                        <CheckCircle2 className="h-8 w-8 text-blue-600" />
                        Spec2Test <span className="text-xs font-bold px-2 py-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white rounded-full ml-2">ULTRA EDITION</span>
                    </h1>
                    <p className="text-slate-500 mt-1">AI TestOps Platform</p>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" className="gap-2" onClick={handleExport} disabled={scenarios.length === 0}>
                        <Download className="h-4 w-4" /> Export Playwright
                    </Button>
                    <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={handleSyncJira} disabled={scenarios.length === 0}>
                        <FileText className="h-4 w-4" /> Link to Jira Xray
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left Column (Side-by-Side) */}
                <div className="lg:col-span-1 space-y-6">
                    {patchFeedback && (
                        <div
                            role="status"
                            className={`rounded-lg border px-4 py-3 text-sm ${
                                patchFeedback.variant === 'success'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                    : patchFeedback.variant === 'warning'
                                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                                      : 'border-blue-200 bg-blue-50 text-blue-900'
                            }`}
                        >
                            {patchFeedback.text}
                            <button
                                type="button"
                                className="ml-3 text-xs font-semibold underline opacity-80 hover:opacity-100"
                                onClick={() => setPatchFeedback(null)}
                            >
                                Dismiss
                            </button>
                        </div>
                    )}
                    <Card ref={ingestionCardRef} className="border-indigo-100 shadow-md">
                        <CardHeader className="bg-indigo-50/50">
                            <CardTitle>Smart Ingestion</CardTitle>
                            <CardDescription>Upload PRDs, paste text, or link Jira.</CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <Tabs value={sourceType} onValueChange={setSourceType} className="w-full">
                                <TabsList className="grid w-full grid-cols-3 mb-4">
                                    <TabsTrigger value="text" className="text-xs">Raw Text</TabsTrigger>
                                    <TabsTrigger value="jira" className="text-xs">Jira Link</TabsTrigger>
                                    <TabsTrigger value="file" className="text-xs">File Upload</TabsTrigger>
                                </TabsList>
                                <TabsContent value="text" className="space-y-4" forceMount>
                                    <Textarea
                                        ref={prdTextareaRef}
                                        id="spec2test-prd-textarea"
                                        placeholder="Enter PRD to analyze..."
                                        className="min-h-[200px]"
                                        value={sourceData}
                                        onChange={(e) => setSourceData(e.target.value)}
                                    />
                                </TabsContent>
                                <TabsContent value="jira" className="space-y-4">
                                    <Input
                                        placeholder="https://jira.com/browse/PROJ-1"
                                        value={sourceData}
                                        onChange={(e) => setSourceData(e.target.value)}
                                    />
                                </TabsContent>
                                <TabsContent value="file" className="space-y-4">
                                    <div className="border-2 border-dashed border-indigo-200 rounded-lg p-8 flex flex-col items-center justify-center text-slate-500 bg-indigo-50/30 hover:bg-indigo-50 transition-colors cursor-pointer relative h-[200px]">
                                        <UploadCloud className="h-10 w-10 mb-2 text-indigo-400" />
                                        <span className="font-medium text-slate-700 text-center px-4">
                                            {fileToUpload ? fileToUpload.name : "Click to Upload PDF or DOCX"}
                                        </span>
                                        <input type="file" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onChange={handleFileUpload} accept=".pdf,.doc,.docx,.txt" />
                                    </div>
                                </TabsContent>
                            </Tabs>
                            <Button
                                className="w-full mt-6 gap-2 bg-slate-900 hover:bg-slate-800 text-white"
                                onClick={sourceType === 'file' ? handleGenerateFromFile : handleGenerate}
                                disabled={
                                    isGenerating
                                    || (sourceType === 'file'
                                        ? !fileToUpload
                                        : !String(sourceData).trim())
                                }
                            >
                                {isGenerating ? "Running TestOps Engine..." : "Analyze & Generate Testcases"}
                            </Button>
                            <Button
                                className="w-full gap-2 border-slate-300 text-slate-700 mt-3"
                                variant="outline"
                                onClick={handleCheckUpdates}
                                disabled={isCheckingUpdates || scenarios.length === 0}
                            >
                                {isCheckingUpdates ? "Comparing Versions..." : "Check for Updates (Diff PRD)"}
                            </Button>

                            {updateAnalysis && (
                                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 p-4 bg-orange-50 border border-orange-200 rounded-md text-sm text-orange-800">
                                    <AlertTriangle className="w-4 h-4 inline mr-2 text-orange-600" />
                                    {updateAnalysis}
                                </motion.div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column (Side-by-Side) */}
                <div className="lg:col-span-1 overflow-hidden">
                    {/* Show results whenever we have scenarios, are loading, or have a grooming report (e.g. API error with 0 scenarios). */}
                    {scenarios.length === 0 && !isGenerating && !groomingReport ? (
                        <div className="h-full min-h-[400px] border-2 border-dashed border-slate-200 rounded-lg flex flex-col items-center justify-center text-slate-400 space-y-4 p-8 bg-slate-50/50">
                            <CheckCircle2 className="h-16 w-16 text-slate-300" />
                            <div className="text-center">
                                <h3 className="text-lg font-medium text-slate-800">TestOps Intelligence is Ready</h3>
                                <p className="mt-1">Analyze a PRD to receive grooming feedback, edge cases, synthetic data, and self-healing scripts.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            {groomingReport && <GroomingReport report={groomingReport} onApplySuggestion={handleApplySuggestion} />}

                            <Tabs defaultValue="scenarios" className="w-full">
                                <TabsList className="mb-4 bg-slate-100/80">
                                    <TabsTrigger value="scenarios">Test Cases ({scenarios.length})</TabsTrigger>
                                    <TabsTrigger value="matrix">Traceability Matrix</TabsTrigger>
                                    <TabsTrigger value="data">Data Generator</TabsTrigger>
                                    <TabsTrigger value="docs">Docs Generator</TabsTrigger>
                                    <TabsTrigger value="visual">Visual UI Audit</TabsTrigger>
                                    <TabsTrigger value="regression">Regression AI Brain</TabsTrigger>
                                </TabsList>

                                <TabsContent value="scenarios" className="space-y-4">
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white p-4 rounded-lg border shadow-sm gap-4 border-indigo-50">
                                        <ScenarioToggle value={filterType} onChange={setFilterType} />
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center space-x-2 border-l pl-4">
                                                <Switch
                                                    id="smoke-test"
                                                    checked={isSmokeTestOnly}
                                                    onCheckedChange={setIsSmokeTestOnly}
                                                />
                                                <Label htmlFor="smoke-test" className="font-semibold text-slate-700 flex items-center gap-1 cursor-pointer">
                                                    Smoke Suite <span className="text-xs font-normal text-slate-400">(P0/P1)</span>
                                                </Label>
                                            </div>
                                            <div className="text-sm font-medium text-slate-500 tracking-tight">
                                                Viewing <span className="text-indigo-600 font-bold">{filteredScenarios.length}</span> items
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-4 h-[600px] overflow-y-auto pr-2 pb-8 custom-scrollbar">
                                        {filteredScenarios.map((scenario, index) => (
                                            <motion.div
                                                key={scenario.id}
                                                initial={{ opacity: 0, x: 20 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                transition={{ delay: Math.min(index * 0.05, 0.5) }}
                                            >
                                                <Card className={`transition-all hover:shadow-md ${['P0', 'P1'].includes(scenario.risk) ? 'border-red-200/60 shadow-sm bg-gradient-to-r from-red-50/30 to-transparent' : 'border-slate-200'}`}>
                                                    <CardHeader className="py-4 pb-2">
                                                        <div className="flex justify-between items-start">
                                                            <div className="space-y-1">
                                                                <CardTitle className="text-lg flex items-center gap-2">
                                                                    <Badge className={`${getRiskColor(scenario.risk)} px-2 py-0 uppercase tracking-widest text-[10px]`}>
                                                                        {scenario.risk}
                                                                    </Badge>
                                                                    {scenario.title}
                                                                    {scenario.smoke_test && (
                                                                        <Badge variant="outline" className="ml-2 bg-yellow-50 text-yellow-700 border-yellow-300 gap-1 text-[10px] uppercase">
                                                                            <PlayCircle className="w-2.5 h-2.5" /> Smoke
                                                                        </Badge>
                                                                    )}
                                                                </CardTitle>
                                                                <CardDescription className="text-base text-slate-700">{scenario.description}</CardDescription>
                                                            </div>
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                {getTypeBadge(scenario.type)}
                                                            </div>
                                                        </div>
                                                    </CardHeader>
                                                    <CardContent className="py-2 pb-4">
                                                        {scenario.prerequisites && (
                                                            <div className="mb-2 text-sm text-slate-600">
                                                                <span className="font-semibold text-slate-800">Prerequisites: </span> {scenario.prerequisites}
                                                            </div>
                                                        )}
                                                        {scenario.steps && scenario.steps.length > 0 && (
                                                            <div className="mb-3">
                                                                <span className="font-semibold text-sm text-slate-800">Steps:</span>
                                                                <ol className="list-decimal list-inside text-sm text-slate-600 space-y-1 mt-1 ml-2">
                                                                    {scenario.steps.map((step, i) => <li key={i}>{step}</li>)}
                                                                </ol>
                                                            </div>
                                                        )}
                                                        {scenario.expected_result && (
                                                            <div className="mb-3 text-sm text-slate-600">
                                                                <span className="font-semibold text-emerald-700">Expected Result: </span> {scenario.expected_result}
                                                            </div>
                                                        )}

                                                        {scenario.test_data && (
                                                            <div className="mt-2 mb-4 bg-slate-900 rounded-md p-3 font-mono text-xs text-green-400 overflow-x-auto border border-slate-800 shadow-inner">
                                                                <div className="flex items-center gap-2 text-slate-400 mb-1 uppercase tracking-wider font-sans text-[10px]">
                                                                    <Database className="w-3 h-3" /> Auto-Generated Payload / Input
                                                                </div>
                                                                {scenario.test_data}
                                                            </div>
                                                        )}
                                                        <div className="flex justify-end border-t border-slate-100 pt-3 mt-2 gap-2">
                                                            <Button variant="outline" size="sm" className="gap-1 border-green-200 text-green-700 hover:bg-green-50 h-8 font-medium">
                                                                <PlayCircle className="h-4 w-4" /> Run
                                                            </Button>
                                                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50 gap-1 px-3 h-8 font-medium">
                                                                <Bug className="h-4 w-4" /> Bug
                                                            </Button>
                                                        </div>
                                                    </CardContent>
                                                </Card>
                                            </motion.div>
                                        ))}
                                        {filteredScenarios.length === 0 && (
                                            <div className="text-center p-8 text-slate-500 border border-dashed rounded-lg bg-slate-50">
                                                {scenarios.length === 0
                                                    ? "No test cases yet. If the red banner above appears, start the backend and retry. Otherwise click Analyze again."
                                                    : "No scenarios match your active filters."}
                                            </div>
                                        )}
                                    </div>
                                </TabsContent>

                                <TabsContent value="matrix">
                                    <TraceabilityMatrix relationships={traceability} />
                                </TabsContent>

                                <TabsContent value="data">
                                    <TestDataGenerator />
                                </TabsContent>

                                <TabsContent value="docs">
                                    <DocsGenerator projectContext={sourceData} />
                                </TabsContent>

                                <TabsContent value="visual">
                                    <VisualAudit />
                                </TabsContent>

                                <TabsContent value="regression">
                                    <RegressionEngine />
                                </TabsContent>
                            </Tabs>
                        </div>
                    )}
                </div>
            </div>
            {/* Ultra QA Chatbot */}
            <QAChatbot projectContext={sourceData} />
        </div>
    );
};

export default Dashboard;
