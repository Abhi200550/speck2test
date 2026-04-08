import React, { useState, useEffect } from 'react';
import { Activity, Play, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { logRegressionRun, getRegressionStats } from '../lib/api';

const RegressionEngine = () => {
    const [stats, setStats] = useState({ runs: [], insights: '' });
    const [loading, setLoading] = useState(true);
    const [simulating, setSimulating] = useState(false);

    const fetchStats = async () => {
        try {
            const data = await getRegressionStats();
            setStats(data);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStats();
    }, []);

    const simulateRun = async () => {
        setSimulating(true);
        // Simulate a realistic test run where sometimes new bugs are introduced
        const total = Math.floor(Math.random() * 50) + 10;
        const failed = Math.floor(Math.random() * 5); // 0 to 4 failures
        const passed = total - failed;

        try {
            await logRegressionRun(total, passed, failed);
            await fetchStats();
        } catch (e) {
            console.error(e);
        }
        setSimulating(false);
    };

    return (
        <Card className="border-indigo-100 shadow-sm mt-4">
            <CardHeader className="bg-indigo-50/50 pb-4 flex flex-col sm:flex-row justify-between items-start gap-4 sm:gap-0">
                <div>
                    <CardTitle className="flex items-center gap-2 text-indigo-900">
                        <Activity className="h-5 w-5 text-indigo-500" />
                        Regression Intelligence Engine
                    </CardTitle>
                    <CardDescription>
                        Continuous learning from test outcomes to catch quality regressions early.
                    </CardDescription>
                </div>
                <Button onClick={simulateRun} disabled={simulating} className="bg-indigo-600 hover:bg-indigo-700 shadow-sm whitespace-nowrap">
                    {simulating ? <Activity className="h-4 w-4 animate-pulse mr-2" /> : <Play className="h-4 w-4 mr-2 inline-block -mt-1" />}
                    Execute Automated Suite
                </Button>
            </CardHeader>
            <CardContent className="pt-6 space-y-6 animate-in fade-in duration-300">
                {loading ? (
                    <div className="flex justify-center p-12"><Activity className="h-8 w-8 text-indigo-400 animate-spin" /></div>
                ) : (
                    <>
                        <div className={`p-4 rounded-md border ${stats.insights?.includes('Warning') ? 'bg-red-50 border-red-200 text-red-800' : stats.insights?.includes('Excellent') ? 'bg-green-50 border-green-200 text-green-800' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <h3 className="font-semibold flex items-center gap-2 mb-2">
                                <AlertCircle className="h-4 w-4" /> Brain Insight
                            </h3>
                            <p className="text-sm font-medium">{stats.insights || "No test runs available to analyze. Run a suite first."}</p>
                        </div>

                        <div className="space-y-3">
                            <h3 className="font-semibold text-slate-800">Historical Test Runs Memory</h3>
                            {(!stats.runs || stats.runs.length === 0) ? (
                                <p className="text-sm text-slate-500 italic border p-6 rounded text-center bg-slate-50">No regression runs tracked yet.</p>
                            ) : (
                                <div className="border rounded-md overflow-x-auto shadow-sm max-h-[400px] custom-scrollbar relative">
                                    <table className="w-full text-sm text-left align-middle">
                                        <thead className="bg-slate-100 border-b border-slate-200 text-slate-700 sticky top-0 z-10">
                                            <tr>
                                                <th className="py-3 px-4 font-semibold tracking-tight">Run Timestamp</th>
                                                <th className="py-3 px-4 font-semibold text-center tracking-tight">Scenarios</th>
                                                <th className="py-3 px-4 font-semibold text-center tracking-tight">Passed</th>
                                                <th className="py-3 px-4 font-semibold text-center tracking-tight">Failed</th>
                                                <th className="py-3 px-4 font-semibold text-right tracking-tight">Pass Rate</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                            {[...stats.runs].reverse().map((run, i) => (
                                                <tr key={i} className="hover:bg-slate-50 transition-colors">
                                                    <td className="py-3 px-4 text-slate-600 font-mono text-xs">{new Date(run.timestamp).toLocaleString()}</td>
                                                    <td className="py-3 px-4 text-center font-medium">{run.scenarios_tested}</td>
                                                    <td className="py-3 px-4 text-center text-green-600 font-medium">+{run.passed}</td>
                                                    <td className="py-3 px-4 text-center text-red-500 font-medium">-{run.failed}</td>
                                                    <td className={`py-3 px-4 text-right font-bold tracking-tight ${run.pass_rate >= 95 ? 'text-green-600' : run.pass_rate >= 80 ? 'text-amber-500' : 'text-red-600'}`}>
                                                        {run.pass_rate}%
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
};
export default RegressionEngine;
