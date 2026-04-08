import React, { useState } from 'react';
import { FileText, Loader2, Copy, Check } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { generateDocsAsync } from '../lib/api';

const DocsGenerator = ({ projectContext }) => {
    const [docType, setDocType] = useState('test_plan');
    const [result, setResult] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleGenerate = async () => {
        setIsGenerating(true);
        setResult('');
        try {
            const res = await generateDocsAsync(docType, projectContext || "No PRD provided yet.");
            setResult(res.document);
        } catch (e) {
            setResult("Error generating document.");
        }
        setIsGenerating(false);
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
                    <FileText className="h-5 w-5 text-indigo-500" />
                    QA Documentation Generator
                </CardTitle>
                <CardDescription>
                    Automatically draft comprehensive Test Plans, Strategies, and Coverage Reports from your PRD.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-4 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <div className="space-y-2 flex-1">
                        <label className="text-sm font-medium text-slate-700">Document Type</label>
                        <Select value={docType} onValueChange={setDocType}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select document" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="test_plan">Master Test Plan</SelectItem>
                                <SelectItem value="strategy">QA Strategy Document</SelectItem>
                                <SelectItem value="coverage">Test Coverage Summary</SelectItem>
                                <SelectItem value="summary">Release Sign-off Report</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <Button onClick={handleGenerate} disabled={isGenerating || !projectContext} className="bg-indigo-600 hover:bg-indigo-700 w-full sm:w-auto h-10 mt-4 sm:mt-0 shadow-sm">
                        {isGenerating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <FileText className="h-4 w-4 mr-2" />}
                        Draft Document
                    </Button>
                </div>
                {!projectContext && !isGenerating && (
                    <p className="text-sm text-amber-600 bg-amber-50 p-2 rounded-md border border-amber-200">
                        Please input or upload a PRD first to generate project-specific documentation.
                    </p>
                )}
                {result && (
                    <div className="mt-6 border border-slate-200 rounded-md relative overflow-hidden bg-white shadow-sm">
                        <div className="flex justify-between items-center bg-slate-50 px-4 py-2 border-b border-slate-200">
                            <span className="text-xs text-slate-500 font-semibold tracking-wider uppercase">Generated Markdown</span>
                            <Button variant="ghost" size="sm" onClick={copyToClipboard} className="h-8 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50">
                                {copied ? <Check className="h-4 w-4 mr-1 text-green-500" /> : <Copy className="h-4 w-4 mr-1" />}
                                {copied ? "Copied" : "Copy"}
                            </Button>
                        </div>
                        <div className="p-4 overflow-auto text-slate-800 font-sans text-sm whitespace-pre-wrap max-h-[500px] custom-scrollbar prose prose-slate">
                            {result}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default DocsGenerator;
