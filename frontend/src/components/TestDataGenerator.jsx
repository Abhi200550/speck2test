import React, { useState } from 'react';
import { Database, Loader2, Download, Copy, Check } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { generateTestDataAsync, waitForBackend } from '../lib/api';

/** Legacy v1 API returned this fixed snippet regardless of type/count — means stale uvicorn. */
const isLegacyMockTable = (text) =>
    typeof text === 'string' &&
    text.includes('Mock Data Table') &&
    text.includes('| Type | Value | Status |') &&
    text.includes('test@spec2test.com');

/** JSON may coerce numbers; avoid false "outdated" warnings. */
const isGeneratorV2Meta = (m) => Number(m?.generator_version) === 2;

const TestDataGenerator = () => {
    const [dataType, setDataType] = useState('credit_card');
    const [count, setCount] = useState('50');
    const [result, setResult] = useState('');
    const [meta, setMeta] = useState(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleGenerate = async () => {
        setIsGenerating(true);
        setResult('');
        setMeta(null);
        try {
            await waitForBackend({ attempts: 4, intervalMs: 400 });
            const res = await generateTestDataAsync(dataType, parseInt(count, 10));
            const table = res?.table ?? res?.data ?? '';
            const md = typeof table === 'string' ? table : JSON.stringify(table, null, 2);
            setResult(md);
            setMeta(res?.meta ?? null);
        } catch (e) {
            setResult(
                `**Error**\n\nCould not reach the API or generation failed. Run backend/start_backend.cmd (port 8001), restart npm run dev, then try again.\n\n_${e?.message || String(e)}_`
            );
        } finally {
            setIsGenerating(false);
        }
    };

    const copyToClipboard = () => {
        navigator.clipboard.writeText(result);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <Card className="border-indigo-100 shadow-sm mt-4">
            <CardHeader className="bg-indigo-50/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-indigo-900">
                    <Database className="h-5 w-5 text-indigo-500" />
                    Synthetic Test Data Generator
                </CardTitle>
                <CardDescription>
                    Generate realistic data arrays (valid, invalid, edge-case) for testing constraints.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-4 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <div className="space-y-2 flex-1">
                        <label className="text-sm font-medium text-slate-700">Data Type Focus</label>
                        <Select value={dataType} onValueChange={setDataType}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="credit_card">Credit Card Numbers</SelectItem>
                                <SelectItem value="email">Email Addresses</SelectItem>
                                <SelectItem value="phone">Phone Numbers</SelectItem>
                                <SelectItem value="names">Names & Addresses</SelectItem>
                                <SelectItem value="passwords">Password Combinations</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-2 w-32">
                        <label className="text-sm font-medium text-slate-700">Row Count</label>
                        <Select value={count} onValueChange={setCount}>
                            <SelectTrigger>
                                <SelectValue placeholder="Count" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="10">10 rows</SelectItem>
                                <SelectItem value="50">50 rows</SelectItem>
                                <SelectItem value="100">100 rows</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Button onClick={handleGenerate} disabled={isGenerating} className="bg-indigo-600 hover:bg-indigo-700 w-full sm:w-auto h-10 mt-4 sm:mt-0">
                        {isGenerating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Database className="h-4 w-4 mr-2" />}
                        Generate Data
                    </Button>
                </div>

                {result && (
                    <div className="mt-6 space-y-3">
                        {isLegacyMockTable(result) && (
                            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                                <p className="font-semibold">Old API still running (fixed email mock)</p>
                                <p className="mt-1">
                                    Requests are hitting an <strong>old API</strong> (often something still on port <code className="rounded bg-amber-100 px-1">8000</code>).
                                    This app uses <code className="rounded bg-amber-100 px-1">8001</code>: run <code className="rounded bg-amber-100 px-1">backend/start_backend.cmd</code>,{' '}
                                    stop and restart <code className="rounded bg-amber-100 px-1">npm run dev</code> so the proxy updates, then Generate again.
                                </p>
                            </div>
                        )}
                        {meta && !isLegacyMockTable(result) && isGeneratorV2Meta(meta) && (
                            <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                                <span className="font-semibold text-slate-800">API</span>
                                {' · '}
                                type <code className="rounded bg-white px-1">{meta.data_type}</code>
                                {' · '}
                                rows <code className="rounded bg-white px-1">{meta.rows_requested}</code>
                                {' · '}
                                engine <code className="rounded bg-white px-1">{meta.engine}</code>
                            </div>
                        )}
                    <div className="border border-slate-700 rounded-md relative overflow-hidden bg-slate-900 shadow-inner">
                        <div className="flex justify-between items-center bg-slate-800 px-4 py-2 border-b border-slate-700">
                            <span className="text-xs text-slate-300 font-mono tracking-wider uppercase">Generated Markdown Table</span>
                            <Button variant="ghost" size="sm" onClick={copyToClipboard} className="h-8 text-slate-300 hover:text-white hover:bg-slate-700">
                                {copied ? <Check className="h-4 w-4 mr-1 text-green-400" /> : <Copy className="h-4 w-4 mr-1" />}
                                {copied ? "Copied" : "Copy"}
                            </Button>
                        </div>
                        <div className="p-4 overflow-auto text-green-400 font-mono text-sm whitespace-pre max-h-[400px] custom-scrollbar">
                            {result}
                        </div>
                    </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default TestDataGenerator;
