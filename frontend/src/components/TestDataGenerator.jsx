import React, { useState } from 'react';
import { Database, Loader2, Download, Copy, Check } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { generateTestDataAsync } from '../lib/api';

const TestDataGenerator = () => {
    const [dataType, setDataType] = useState('credit_card');
    const [count, setCount] = useState('50');
    const [result, setResult] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleGenerate = async () => {
        setIsGenerating(true);
        setResult('');
        try {
            const res = await generateTestDataAsync(dataType, parseInt(count));
            setResult(res.table);
        } catch (e) {
            setResult("Error generating data.");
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
                    <div className="mt-6 border border-slate-700 rounded-md relative overflow-hidden bg-slate-900 shadow-inner">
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
                )}
            </CardContent>
        </Card>
    );
};

export default TestDataGenerator;
