import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, Bot } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { sendChatMessage } from '../lib/api';

const QAChatbot = ({ projectContext }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([{ role: "assistant", content: "Hi! I'm your Senior QA Architect. What can I help you test?" }]);
    const [inputMsg, setInputMsg] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const bottomRef = useRef(null);

    useEffect(() => {
        if (isOpen) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isOpen]);

    const handleSend = async () => {
        if (!inputMsg.trim()) return;
        const userMsg = { role: 'user', content: inputMsg };
        const newHistory = [...messages, userMsg];
        setMessages(newHistory);
        setInputMsg('');
        setIsTyping(true);

        try {
            const resp = await sendChatMessage(userMsg.content, messages.slice(1).map(m => ({ role: m.role, content: m.content })), projectContext || "No PRD provided yet.");
            setMessages([...newHistory, { role: 'assistant', content: resp.reply }]);
        } catch (e) {
            setMessages([...newHistory, { role: 'assistant', content: "Connection error." }]);
        }
        setIsTyping(false);
    };

    if (!isOpen) {
        return (
            <Button
                onClick={() => setIsOpen(true)}
                className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-2xl bg-indigo-600 hover:bg-indigo-700 flex items-center justify-center p-0"
            >
                <MessageSquare className="h-6 w-6 text-white" />
            </Button>
        );
    }

    return (
        <Card className="fixed bottom-6 right-6 w-80 md:w-96 shadow-2xl border-indigo-200 z-50 flex flex-col h-[500px]">
            <CardHeader className="bg-indigo-600 text-white rounded-t-lg p-3 flex flex-row items-center justify-between">
                <div className="flex items-center gap-2">
                    <Bot className="h-5 w-5" />
                    <CardTitle className="text-sm font-medium">Ultra QA Buddy</CardTitle>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setIsOpen(false)} className="h-6 w-6 text-white hover:bg-transparent hover:text-white/80">
                    <X className="h-4 w-4" />
                </Button>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 custom-scrollbar">
                {messages.map((m, i) => (
                    <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`text-sm px-3 py-2 rounded-lg max-w-[85%] ${m.role === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'}`}>
                            <div className="whitespace-pre-wrap font-sans">{m.content}</div>
                        </div>
                    </div>
                ))}
                {isTyping && (
                    <div className="flex justify-start">
                        <div className="bg-white border px-3 py-2 rounded-lg text-slate-400 text-xs italic shadow-sm">Architect is thinking...</div>
                    </div>
                )}
                <div ref={bottomRef} />
            </CardContent>
            <CardFooter className="p-3 bg-white border-t rounded-b-lg">
                <form onSubmit={e => { e.preventDefault(); handleSend(); }} className="flex w-full gap-2">
                    <Input
                        value={inputMsg}
                        onChange={(e) => setInputMsg(e.target.value)}
                        placeholder="Ask a testing question..."
                        className="flex-1 h-10 border-slate-300"
                    />
                    <Button type="submit" size="icon" disabled={isTyping || !inputMsg.trim()} className="bg-indigo-600 hover:bg-indigo-700 h-10 w-10 shrink-0">
                        <Send className="h-4 w-4" />
                    </Button>
                </form>
            </CardFooter>
        </Card>
    );
};

export default QAChatbot;
