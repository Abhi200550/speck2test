import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertCircle, FileWarning, CheckCircle, Info } from "lucide-react";

const GroomingReport = ({ report, onApplySuggestion }) => {
    if (!report) return null;

    const getScoreColor = (score) => {
        if (score >= 80) return "text-green-600";
        if (score >= 60) return "text-amber-500";
        return "text-red-500";
    };

    return (
        <Card className="mb-8 border-l-4 border-l-amber-500 shadow-sm">
            <CardHeader className="bg-amber-50/50 pb-4">
                <div className="flex justify-between items-start">
                    <div className="space-y-1">
                        <CardTitle className="flex items-center gap-2">
                            <FileWarning className="h-5 w-5 text-amber-500" />
                            Requirement Grooming Report
                        </CardTitle>
                        <CardDescription>
                            AI analysis of PRD ambiguity, missing details, and contradictions.
                        </CardDescription>
                    </div>
                    <div className="text-right">
                        <div className={`text-3xl font-bold tracking-tight ${getScoreColor(report.overall_score)}`}>
                            {report.overall_score}/100
                        </div>
                        <div className="text-sm font-medium text-slate-500 uppercase tracking-wider">
                            Quality Score
                        </div>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="mb-6 flex items-center gap-2">
                    <span className="font-semibold text-slate-700">Status:</span>
                    {report.is_ready_for_testing ? (
                        <Badge className="bg-green-100 text-green-800 hover:bg-green-100 gap-1"><CheckCircle className="h-3 w-3" /> Ready for Automation</Badge>
                    ) : (
                        <Badge variant="destructive" className="gap-1"><AlertCircle className="h-3 w-3" /> Needs Clarification</Badge>
                    )}
                </div>

                {report.issues && report.issues.length > 0 ? (
                    <div className="space-y-4">
                        <h4 className="font-medium text-sm text-slate-500 uppercase tracking-wider">Identified Issues:</h4>
                        {report.issues.map((issue, idx) => (
                            <div key={idx} className="p-4 rounded-lg border bg-slate-50 flex gap-4">
                                <div className="mt-0.5">
                                    <Info className="h-5 w-5 text-indigo-500" />
                                </div>
                                <div className="space-y-1 w-full">
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-slate-800 capitalize">{issue.issue_type.replace('_', ' ')}</span>
                                    </div>
                                    <p className="text-sm text-slate-600">{issue.description}</p>
                                    <div className="mt-3 text-sm text-indigo-700 bg-indigo-50 p-3 rounded-md border border-indigo-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                                        <div className="italic">
                                            <span className="font-semibold not-italic mr-1">AI Suggestion:</span> {issue.suggestion}
                                        </div>
                                        {onApplySuggestion && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="shrink-0 border-indigo-200 text-indigo-600 hover:bg-indigo-50"
                                                onClick={() => onApplySuggestion(issue)}
                                            >
                                                Apply AI Suggestion
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-slate-500 text-sm">No critical ambiguities found. The PRD is exceptionally well-written!</p>
                )}
            </CardContent>
        </Card>
    );
};

export default GroomingReport;
