import React, { useState } from 'react';
import { ScanSearch, Loader2, Image as ImageIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { visualAuditAsync } from '../lib/api';

/**
 * Matches backend `normalize_audit_url`: trims, splits two glued https://… segments,
 * adds https:// when missing, validates host.
 */
function normalizeAuditUrl(raw) {
    const s0 = String(raw ?? '').trim();
    if (!s0) return { ok: false, error: 'Enter a URL.' };

    let s = s0;
    const protoRe = /https?:\/\//gi;
    const matches = [...s.matchAll(protoRe)];
    if (matches.length > 1) {
        const chunks = matches.map((m, i) => {
            const start = m.index;
            const end = i + 1 < matches.length ? matches[i + 1].index : s.length;
            return s.slice(start, end).trim();
        });
        s = chunks.reduce((best, cur) => (cur.length > best.length ? cur : best), chunks[0]);
    }

    if (!/^https?:\/\//i.test(s)) {
        s = `https://${s.replace(/^\/+/, '')}`;
    }

    let u;
    try {
        u = new URL(s);
    } catch {
        return { ok: false, error: 'Invalid URL. Use http:// or https:// with a valid host.' };
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return { ok: false, error: 'Only http and https URLs are allowed.' };
    }
    if (!u.hostname) {
        return { ok: false, error: 'Invalid URL: missing host.' };
    }
    return { ok: true, url: u.href };
}

function formatAxiosDetail(data) {
    if (!data) return null;
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail)) {
        return data.detail.map((x) => (typeof x === 'object' && x?.msg ? x.msg : String(x))).join(' ');
    }
    return null;
}

const VisualAudit = () => {
    const [url, setUrl] = useState('https://example.com');
    const [isAuditing, setIsAuditing] = useState(false);
    const [result, setResult] = useState(null);
    const [errorMsg, setErrorMsg] = useState('');

    const handleAudit = async () => {
        const normalized = normalizeAuditUrl(url);
        if (!normalized.ok) {
            setErrorMsg(normalized.error);
            setResult(null);
            return;
        }

        setIsAuditing(true);
        setErrorMsg('');
        setResult(null);
        try {
            const res = await visualAuditAsync(normalized.url);
            if (res.error) {
                setErrorMsg(res.error);
                if (res.report || res.image_base64) {
                    setResult({
                        report: res.report,
                        image_base64: res.image_base64,
                        engine: res.engine,
                    });
                }
            } else {
                setResult(res);
            }
        } catch (e) {
            const detail = formatAxiosDetail(e?.response?.data);
            setErrorMsg(detail || e?.message || 'Failed to connect to backend audit service.');
        }
        setIsAuditing(false);
    };

    return (
        <Card className="border-indigo-100 shadow-sm mt-4">
            <CardHeader className="bg-indigo-50/50 pb-4">
                <CardTitle className="flex items-center gap-2 text-indigo-900">
                    <ScanSearch className="h-5 w-5 text-indigo-500" />
                    Visual UI Test Audit
                </CardTitle>
                <CardDescription>
                    Provide a URL to capture a full-page headless browser screenshot and perform an AI-driven Accessibility & UI/UX Audit.
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-4 animate-in fade-in duration-300">
                <div className="flex flex-col sm:flex-row gap-4 items-end">
                    <div className="space-y-2 flex-1">
                        <label className="text-sm font-medium text-slate-700">Target URL</label>
                        <Input
                            value={url}
                            onChange={e => setUrl(e.target.value)}
                            placeholder="https://staging.myapp.com"
                            className="h-10"
                        />
                    </div>
                    <Button onClick={handleAudit} disabled={isAuditing || !url} className="bg-indigo-600 hover:bg-indigo-700 h-10 w-full sm:w-auto shadow-sm">
                        {isAuditing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ScanSearch className="h-4 w-4 mr-2" />}
                        Run Automated Audit
                    </Button>
                </div>

                {errorMsg && (
                    <div className="p-3 bg-red-50 text-red-600 text-sm rounded-md border border-red-200">
                        {errorMsg}
                    </div>
                )}

                {result && (
                    <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                                <ImageIcon className="h-4 w-4 text-slate-500" />
                                Captured Snapshot
                            </h3>
                            <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50 relative min-h-[300px] flex items-start justify-center p-2 custom-scrollbar">
                                {result.image_base64 ? (
                                    <img src={`data:image/png;base64,${result.image_base64}`} alt="Page Snapshot" className="object-contain max-h-[800px] w-full rounded shadow-sm border border-slate-200" />
                                ) : (
                                    <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                                        <span className="text-sm text-slate-400 font-medium">No image captured</span>
                                        {errorMsg && (
                                            <p className="text-xs text-red-700 whitespace-pre-wrap font-mono text-left w-full max-h-40 overflow-auto border border-red-100 rounded bg-red-50/80 p-2">
                                                {errorMsg}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <h3 className="font-semibold text-slate-800">
                                AI Audit Findings
                                {result.engine && result.engine !== 'none' && (
                                    <span className="ml-2 text-xs font-normal text-slate-500">
                                        ({result.engine})
                                    </span>
                                )}
                            </h3>
                            <div className="p-4 border border-slate-200 rounded-md bg-white shadow-inner overflow-auto h-[600px] lg:h-[800px] custom-scrollbar prose prose-slate text-sm whitespace-pre-wrap">
                                {result.report}
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

export default VisualAudit;
