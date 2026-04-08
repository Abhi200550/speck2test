import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const TraceabilityMatrix = ({ relationships = [] }) => {
    if (!relationships.length) {
        return (
            <div className="p-8 text-center text-slate-500 border rounded-lg bg-slate-50">
                No traceability data available yet. Generate scenarios first!
            </div>
        );
    }

    return (
        <div className="border rounded-lg overflow-hidden bg-white shadow-sm">
            <Table>
                <TableHeader className="bg-slate-50">
                    <TableRow>
                        <TableHead className="w-1/3">Requirement / PRD Section</TableHead>
                        <TableHead>Test Cases Covering This</TableHead>
                        <TableHead className="w-32 text-center">Status</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {relationships.map((rel, idx) => (
                        <TableRow key={idx}>
                            <TableCell className="font-medium align-top">
                                {rel.requirement}
                            </TableCell>
                            <TableCell>
                                <ul className="list-disc list-inside space-y-1">
                                    {rel.scenarios.map((s, i) => (
                                        <li key={i} className="text-sm text-slate-700">
                                            {s.title}
                                            {s.type === 'negative' && (
                                                <Badge variant="destructive" className="ml-2 text-[10px] uppercase">Negative</Badge>
                                            )}
                                            {s.type === 'bva' && (
                                                <Badge variant="outline" className="ml-2 text-[10px] uppercase border-amber-500 text-amber-600">BVA</Badge>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </TableCell>
                            <TableCell className="text-center align-top">
                                {rel.scenarios.length > 0 ? (
                                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Covered</Badge>
                                ) : (
                                    <Badge variant="destructive">Missing</Badge>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
};

export default TraceabilityMatrix;
