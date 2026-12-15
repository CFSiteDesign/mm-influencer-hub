import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { generateCreatorCode } from '@/lib/code-gen';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { relativeTime } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { Copy, Download, LogOut, Mail, RefreshCw, CalendarDays, Link2, Plus } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import theoroxLogo from '@/assets/theorox-logo.png';
import madMonkeyLogo from '@/assets/mad-monkey-logo.png';
import { motion, AnimatePresence } from 'framer-motion';
import TakeoverDashboard from '@/components/TakeoverDashboard';
import AddPartnerDialog from '@/components/partners/AddPartnerDialog';
import PartnerInviteDialog from '@/components/partners/PartnerInviteDialog';
import PartnerDealDialog, { type PartnerDeal } from '@/components/partners/PartnerDealDialog';
import { isPartner, partnerCodeSeed, rateOf } from '@/lib/partners';
import EmailPreviewDialog from '@/components/EmailPreviewDialog';
import { EMAIL_LOG_LIST_COLUMNS } from '@/lib/emailLog';

export default function DashboardPage() {
  const applicantPath = (id: string) => `/applicants/${id}`;
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [applicants, setApplicants] = useState<any[]>([]);
  const [takeoverMode, setTakeoverMode] = useState(false);
  const [applicationsOpen, setApplicationsOpen] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.from('app_settings').select('value').eq('key', 'applications_open').maybeSingle()
      .then(({ data }) => setApplicationsOpen(Boolean((data?.value as any)?.open)));
  }, []);

  const toggleApplications = async (next: boolean) => {
    const prev = applicationsOpen;
    setApplicationsOpen(next);
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'applications_open', value: { open: next }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
    if (error) {
      setApplicationsOpen(prev);
      toast.error('Could not update application status');
    } else {
      toast.success(next ? 'Applications are now OPEN' : 'Applications are now CLOSED');
    }
  };
  const [creatorCodes, setCreatorCodes] = useState<any[]>([]);
  const [totalCodes, setTotalCodes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  // Partner Hub: partners sit in the same queue, with their own filter.
  const [typeFilter, setTypeFilter] = useState<'All' | 'Creators' | 'Partners'>('All');
  const [addPartnerOpen, setAddPartnerOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [dealFor, setDealFor] = useState<any | null>(null);
  const [sortOrder, setSortOrder] = useState('newest');
  const [page, setPage] = useState(1);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [emailLogsLoading, setEmailLogsLoading] = useState(false);
  const [previewEmailId, setPreviewEmailId] = useState<string | null>(null);
  const [showEmailLog, setShowEmailLog] = useState(false);
  const rowsPerPage = 25;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchApplicants = async () => {
    setLoading(true);
    // Each dashboard only sees its own applicants. Production codes aren't
    // shown in the test dashboard.
    const [applicantsRes, codesRes] = await Promise.all([
      // Deleted applications are hidden but kept in the database (Phase 3 item 7).
      (supabase as any).from('applicants').select('*').is('deleted_at', null).order('submitted_at', { ascending: false }),
      // Deactivated codes (creator removed from the hub) are neither listed nor counted.
      supabase.from('creator_codes').select('*').eq('active', true).order('created_at', { ascending: false }),
    ]);

    if (applicantsRes.error) {
      toast.error('Failed to load applications');
    } else {
      setApplicants(applicantsRes.data || []);
    }
    const codes = codesRes.data || [];
    setCreatorCodes(codes);
    setTotalCodes(codes.length);
    setLoading(false);
  };

  const fetchEmailLogs = async () => {
    setEmailLogsLoading(true);
    const { data, error } = await supabase
      .from('email_send_log')
      .select(EMAIL_LOG_LIST_COLUMNS)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!error) setEmailLogs(data || []);
    setEmailLogsLoading(false);
  };

  useEffect(() => {
    fetchApplicants();
  }, []);

  // Partners get the deal dialog first (decision 1: commission % and guest
  // discount % per partner), then the normal approval.
  const handleApprove = (applicant: any) => {
    if (isPartner(applicant)) setDealFor(applicant);
    else approveApplicant(applicant);
  };

  const approvePartnerWithDeal = async (deal: PartnerDeal) => {
    if (!dealFor) return;
    const { error } = await supabase.from('applicants').update(deal as any).eq('id', dealFor.id);
    if (error) { toast.error(error.message || 'Could not save the deal'); return; }
    const applicant = { ...dealFor, ...deal };
    setDealFor(null);
    await approveApplicant(applicant);
  };

  const approveApplicant = async (applicant: any) => {
    try {
      const { error: approveError } = await supabase
        .from('applicants')
        .update({ status: 'approved' })
        .eq('id', applicant.id);
      if (approveError) throw approveError;

      // Partner codes are the organisation name squashed into one word + 10 (Sharebus10).
      const { code, method } = await generateCreatorCode(
        isPartner(applicant) ? (partnerCodeSeed(applicant) || applicant.full_name) : applicant.full_name,
      );
      if (!code) {
        toast.error('Code generation exhausted. Please assign manually.');
        await fetchApplicants();
        return;
      }

      const { error: codeError } = await supabase
        .from('creator_codes')
        .insert([{ code, applicant_id: applicant.id, method }]);
      if (codeError) throw codeError;

      // Get next creator ID
      const { data: idData } = await supabase.rpc('next_creator_id');
      const creatorId = idData || null;

      const { error: finalError } = await supabase
        .from('applicants')
        .update({ creator_code: code, status: 'code_generated', creator_id: creatorId })
        .eq('id', applicant.id);
      if (finalError) throw finalError;

      await supabase.from('status_log').insert([{
        applicant_id: applicant.id,
        from_status: 'pending',
        to_status: 'code_generated',
        changed_by: user?.email || 'system',
        note: `Approved and code generated: ${code} (${creatorId || 'no ID'})`
      }]);

      // Partners skip the Creator Hub welcome / stay-dates email entirely and
      // only get the (partner-worded) code email.
      const partner = isPartner(applicant);

      // New booking-flow welcome email (with stay-dates link) + revenue-tracker sync.
      // Internal "new code to create" notification to the codes team.
      supabase.functions.invoke('send-approval-email', {
        body: {
          applicantName: applicant.full_name,
          creatorCode: code,
          codeMethod: method,
          email: applicant.email,
          primarySocial: applicant.primary_social_link,
          secondarySocial: applicant.secondary_social_link,
          creatorId,
          skipWelcome: false,
          isPartner: partner,
          ...(partner ? {
            contactName: applicant.partner_contact_name || null,
            website: applicant.website || null,
            commissionPct: rateOf(applicant.commission_pct),
            discountPct: rateOf(applicant.guest_discount_pct),
          } : {}),
        },
      }).then(({ error }) => {
        if (error) console.error('Internal approval email failed:', error);
      });

      if (!partner) {
        supabase.functions.invoke('send-creator-welcome-email-test', {
          body: {
            creatorName: applicant.full_name,
            creatorCode: code,
            creatorId,
            email: applicant.email,
            bookingToken: applicant.booking_token,
          },
        }).then(({ error }) => {
          if (error) console.error('Welcome email failed:', error);
        });
      }

      supabase.functions.invoke('sync-creator-revenue', {
        body: {
          code,
          name: applicant.full_name,
          creator_id: creatorId,
          ...(partner ? { is_partner: true, commission_pct: rateOf(applicant.commission_pct) } : {}),
        },
      }).then(({ data, error }) => {
        if (error) console.error('Revenue tracker sync failed:', error);
        else if (data?.status === 409) console.log('Creator already exists in revenue tracker');
      });

      toast.success(`Approved! Code: ${code} (${creatorId})`);
      fetchApplicants();
    } catch (error: any) {
      toast.error(error.message || 'Failed to approve applicant');
    }
  };

  const handleDisapprove = async (applicant: any) => {
    try {
      const { error } = await supabase
        .from('applicants')
        .update({ status: 'disapproved' })
        .eq('id', applicant.id);
      if (error) throw error;

      await supabase.from('status_log').insert([{
        applicant_id: applicant.id,
        from_status: 'pending',
        to_status: 'disapproved',
        changed_by: user?.email || 'system',
      }]);

      // Send disapproval email (don't block UI on failure)
      supabase.functions.invoke('send-disapproval-email', {
        body: { applicantName: applicant.full_name, email: applicant.email },
      }).catch((e) => console.error('Disapproval email failed:', e));

      toast.success('Application disapproved');
      fetchApplicants();
    } catch (error: any) {
      toast.error(error.message || 'Failed to disapprove applicant');
    }
  };

  const handleMarkAsDone = async (applicant: any) => {
    try {
      const { error } = await supabase
        .from('applicants')
        .update({ status: 'done' })
        .eq('id', applicant.id);
      if (error) throw error;

      await supabase.from('status_log').insert([{
        applicant_id: applicant.id,
        from_status: 'code_generated',
        to_status: 'done',
        changed_by: user?.email || 'system',
      }]);

      toast.success('Code marked as created');
      fetchApplicants();
    } catch (error: any) {
      toast.error(error.message || 'Failed to mark as done');
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast.success('Code copied!');
  };

  const exportCSV = () => {
    const headers = ['Creator ID', 'Name', 'Email', 'WhatsApp', 'Social Handle', 'Status', 'Code', 'Submitted'];
    const rows = filtered.map(a => [
      a.creator_id || '',
      a.full_name,
      a.email || '',
      a.whatsapp_number || '',
      a.social_handle || (a.primary_social_link || ''),
      a.status,
      a.creator_code || '',
      new Date(a.submitted_at).toLocaleDateString(),
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `creators-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exported!');
  };

  const totalApps = applicants.length;
  const pendingApps = applicants.filter(a => a.status === 'pending').length;
  const approvedApps = applicants.filter(a => ['approved', 'code_generated', 'done'].includes(a.status)).length;
  const codesToAdd = applicants.filter(a => a.status === 'code_generated');

  // Combine applicants and codes into a unified list
  const combinedList = [
    ...applicants.map(a => ({ ...a, _source: 'applicant' as const })),
    ...creatorCodes
      .filter(c => !applicants.some(a => a.creator_code === c.code || a.id === c.applicant_id))
      .map(c => ({
        id: c.id,
        full_name: c.creator_name || '—',
        email: c.creator_email || '—',
        whatsapp_number: '—',
        primary_social_link: c.social_handle ? `https://instagram.com/${c.social_handle}` : '',
        social_handle: c.social_handle || '—',
        status: 'done',
        creator_code: c.code,
        creator_id: c.creator_id || '—',
        submitted_at: c.created_at,
        _source: 'code' as const,
      })),
  ];

  let filtered = [...combinedList];
  if (debouncedSearch) {
    const s = debouncedSearch.toLowerCase();
    filtered = filtered.filter(a => 
      a.full_name.toLowerCase().includes(s) || 
      a.email.toLowerCase().includes(s) || 
      (a.creator_code && a.creator_code.toLowerCase().includes(s)) ||
      (a.creator_id && a.creator_id.toLowerCase().includes(s)) ||
      (a.social_handle && a.social_handle.toLowerCase().includes(s)) ||
      // Where they're from ("Cambodia", "Melbourne") and what they are ("DJ", "Partner").
      (a.city_country && a.city_country.toLowerCase().includes(s)) ||
      (a.creator_type && a.creator_type.toLowerCase().includes(s))
    );
  }
  if (typeFilter !== 'All') {
    filtered = filtered.filter(a => (typeFilter === 'Partners') === isPartner(a));
  }
  if (statusFilter !== 'All') {
    const statusMap: Record<string, string> = {
      'Pending': 'pending', 'Approved': 'approved', 'Disapproved': 'disapproved',
      'Code Generated': 'code_generated', 'Done': 'done'
    };
    filtered = filtered.filter(a => a.status === statusMap[statusFilter]);
  }
  if (sortOrder === 'newest') filtered.sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime());
  else if (sortOrder === 'oldest') filtered.sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime());
  else if (sortOrder === 'name') filtered.sort((a, b) => a.full_name.localeCompare(b.full_name));

  // Always float undecided (pending) applicants to the top, regardless of sort order
  filtered.sort((a, b) => {
    const aPending = a.status === 'pending' ? 0 : 1;
    const bPending = b.status === 'pending' ? 0 : 1;
    return aPending - bPending;
  });

  const totalPages = Math.ceil(filtered.length / rowsPerPage);
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: 'bg-orange-100 text-orange-800 hover:bg-orange-200',
      approved: 'bg-blue-100 text-blue-800 hover:bg-blue-200',
      disapproved: 'bg-destructive/10 text-destructive hover:bg-destructive/20',
      code_generated: 'bg-purple-100 text-purple-800 hover:bg-purple-200',
      done: 'bg-green-100 text-green-800 hover:bg-green-200',
    };
    const labels: Record<string, string> = {
      pending: 'Pending', approved: 'Approved', disapproved: 'Disapproved',
      code_generated: 'Code Ready', done: 'Done'
    };
    return <Badge className={styles[status] || ''}>{labels[status] || status}</Badge>;
  };

  return (
    <div className={`min-h-screen p-3 sm:p-6 transition-colors ${takeoverMode ? 'bg-orange-50' : 'bg-muted'}`}>
      <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex flex-col items-start">
            <img src={theoroxLogo} alt="TheoroX" className="h-8 sm:h-10 opacity-60 mb-1" />
            <img src={madMonkeyLogo} alt="Mad Monkey" className="h-10 sm:h-14 drop-shadow-md mb-1" />
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-foreground">
              Dashboard
            </h1>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
            <div className={`flex items-center gap-2 rounded-md border px-3 py-1.5 whitespace-nowrap ${applicationsOpen ? 'border-green-500 bg-green-50' : 'border-destructive/40 bg-destructive/5'}`}>
              <Label htmlFor="applications-open" className="text-xs sm:text-sm font-semibold cursor-pointer">
                {applicationsOpen === null ? 'Applications' : applicationsOpen ? 'Applications Open' : 'Applications Closed'}
              </Label>
              <Switch
                id="applications-open"
                checked={!!applicationsOpen}
                disabled={applicationsOpen === null}
                onCheckedChange={toggleApplications}
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => setAddPartnerOpen(true)} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <Plus className="h-3.5 w-3.5" />
              Add partner
            </Button>
            <Button variant="outline" size="sm" onClick={() => setInviteOpen(true)} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <Link2 className="h-3.5 w-3.5" />
              Partner apply link
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/bookings')} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <CalendarDays className="h-3.5 w-3.5" />
              Bookings
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/codes')} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              View Codes
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/reports')} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              Reports
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/properties')} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              GM Emails
            </Button>
            <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <Download className="h-3.5 w-3.5" />
              Export
            </Button>
            <Button variant="outline" size="sm" onClick={fetchApplicants} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={signOut} className="gap-1 text-xs sm:text-sm whitespace-nowrap">
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Mode toggle */}
        <div className={`flex items-center justify-between rounded-lg border-2 p-3 transition-colors ${takeoverMode ? 'border-orange-500 bg-orange-100' : 'border-border bg-background'}`}>
          <Label htmlFor="takeover-mode" className={`text-sm font-bold cursor-pointer ${takeoverMode ? 'text-orange-700' : 'text-foreground'}`}>
            Creator Takeover
          </Label>
          <Switch
            id="takeover-mode"
            checked={takeoverMode}
            onCheckedChange={setTakeoverMode}
            className="data-[state=checked]:bg-orange-500"
          />
        </div>

        {takeoverMode ? <TakeoverDashboard /> : <>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card>
            <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6"><CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Total Codes</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0"><div className="text-2xl sm:text-3xl font-bold">{totalCodes}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6"><CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Applications</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0"><div className="text-2xl sm:text-3xl font-bold">{totalApps}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6"><CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">Approved</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0"><div className="text-2xl sm:text-3xl font-bold">{totalCodes}</div></CardContent>
          </Card>
          <Card className="border-green-200 bg-green-50">
            <CardHeader className="pb-1 sm:pb-2 p-3 sm:p-6"><CardTitle className="text-xs sm:text-sm font-medium text-green-700">Pending</CardTitle></CardHeader>
            <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0"><div className="text-2xl sm:text-3xl font-bold text-green-800">{pendingApps}</div></CardContent>
          </Card>
        </div>
        {/* Email Send Log */}
        <Card>
          <CardHeader className="p-3 sm:p-6 cursor-pointer" onClick={() => { setShowEmailLog(!showEmailLog); if (!showEmailLog && emailLogs.length === 0) fetchEmailLogs(); }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                <CardTitle className="text-base sm:text-lg">Email Send Log</CardTitle>
              </div>
              <Button variant="ghost" size="sm" className="text-xs">{showEmailLog ? 'Hide' : 'Show'}</Button>
            </div>
          </CardHeader>
          {showEmailLog && (
            <CardContent className="p-3 sm:p-6 pt-0">
              <div className="flex items-center justify-between gap-2 mb-3">
                <p className="text-xs text-muted-foreground">Click an email to see what was sent.</p>
                <Button variant="outline" size="sm" onClick={fetchEmailLogs} className="gap-1 text-xs">
                  <RefreshCw className="h-3 w-3" /> Refresh
                </Button>
              </div>
              {emailLogsLoading ? (
                <p className="text-center py-6 text-muted-foreground text-sm">Loading email logs...</p>
              ) : emailLogs.length === 0 ? (
                <p className="text-center py-6 text-muted-foreground text-sm">No emails logged yet. Logs will appear here after the next approval.</p>
              ) : (
                <>
                  <div className="hidden md:block rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Template</TableHead>
                          <TableHead>Recipient</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Details</TableHead>
                          <TableHead>Sent At</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {emailLogs.map(log => (
                          <TableRow
                            key={log.id}
                            role="button"
                            tabIndex={0}
                            aria-label={`View email ${log.template_name} to ${log.recipient_email}`}
                            className="cursor-pointer"
                            onClick={() => setPreviewEmailId(log.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPreviewEmailId(log.id); } }}
                          >
                            <TableCell>
                              <Badge variant="secondary" className="text-xs font-normal">{log.template_name}</Badge>
                            </TableCell>
                            <TableCell className="text-sm truncate max-w-[200px]">{log.recipient_email}</TableCell>
                            <TableCell>
                              <Badge className={log.status === 'sent' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                                {log.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                              {log.error_message || (log.metadata as any)?.creatorName || (log.metadata as any)?.applicantName || (log.metadata as any)?.fullName || '—'}
                            </TableCell>
                            <TableCell className="text-sm text-muted-foreground">{relativeTime(log.created_at)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="md:hidden space-y-2">
                    {emailLogs.map(log => (
                      <button
                        type="button"
                        key={log.id}
                        aria-label={`View email ${log.template_name} to ${log.recipient_email}`}
                        onClick={() => setPreviewEmailId(log.id)}
                        className="block w-full text-left border rounded-lg p-3 space-y-1 hover:bg-muted/50"
                      >
                        <div className="flex items-center justify-between">
                          <Badge variant="secondary" className="text-xs">{log.template_name}</Badge>
                          <Badge className={log.status === 'sent' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                            {log.status}
                          </Badge>
                        </div>
                        <p className="text-sm truncate">{log.recipient_email}</p>
                        {((log.metadata as any)?.creatorName || (log.metadata as any)?.applicantName) && (
                          <p className="text-xs font-medium truncate">
                            {(log.metadata as any)?.creatorName || (log.metadata as any)?.applicantName}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">{relativeTime(log.created_at)}</p>
                        {log.error_message && <p className="text-xs text-red-600 truncate">{log.error_message}</p>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          )}
        </Card>
        <EmailPreviewDialog logId={previewEmailId} onClose={() => setPreviewEmailId(null)} />

        {/* Codes to Add - shown at top for quick action */}
        {codesToAdd.length > 0 && (
          <Card className="border-purple-200 bg-purple-50">
            <CardHeader className="p-3 sm:p-6 pb-2">
              <CardTitle className="text-base sm:text-lg text-purple-800">Codes to Add ({codesToAdd.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-6 pt-0 space-y-2">
              {codesToAdd.map((app) => (
                <div key={app.id} className="flex items-center justify-between bg-background rounded-lg p-3 border cursor-pointer hover:bg-muted/50" onClick={() => navigate(applicantPath(app.id))}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground">{app.creator_id || '—'}</span>
                    <span className="font-mono text-sm font-bold">{app.creator_code}</span>
                  </div>
                  <Button size="sm" className="bg-primary hover:bg-primary/90 shrink-0" onClick={(e) => { e.stopPropagation(); handleMarkAsDone(app); }}>
                    Mark as Done
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Applications - Mobile card view + Desktop table */}
        <Card>
          <CardHeader className="p-3 sm:p-6">
            <CardTitle className="text-base sm:text-lg">All Creators & Applications</CardTitle>
            <div className="flex flex-col gap-3 mt-3 sm:mt-4">
              <Input placeholder="Search name, email, code, location or type…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="flex gap-2">
                <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v as typeof typeFilter); setPage(1); }}>
                  <SelectTrigger className="flex-1" aria-label="Creators or partners"><SelectValue placeholder="Type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">Creators and partners</SelectItem>
                    <SelectItem value="Creators">Creators</SelectItem>
                    <SelectItem value="Partners">Partners</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Filter" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Statuses</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Approved">Approved</SelectItem>
                    <SelectItem value="Disapproved">Disapproved</SelectItem>
                    <SelectItem value="Code Generated">Code Generated</SelectItem>
                    <SelectItem value="Done">Done</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={sortOrder} onValueChange={(v) => { setSortOrder(v); setPage(1); }}>
                  <SelectTrigger className="flex-1"><SelectValue placeholder="Sort" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="oldest">Oldest first</SelectItem>
                    <SelectItem value="name">Name A-Z</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0 sm:pt-0">
            {/* Desktop table */}
            <div className="hidden md:block rounded-md border">
              <Table>
                <TableHeader>
                   <TableRow>
                     <TableHead>ID</TableHead>
                     <TableHead>Name</TableHead>
                     <TableHead>Email</TableHead>
                     <TableHead>Handle</TableHead>
                     <TableHead>From</TableHead>
                     <TableHead>Status</TableHead>
                     <TableHead>Code</TableHead>
                     <TableHead>Submitted</TableHead>
                     <TableHead className="text-right">Actions</TableHead>
                   </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                   <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                 ) : paginated.length === 0 ? (
                   <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No applications found.</TableCell></TableRow>
                  ) : (
                    paginated.map((app) => (
                      <TableRow key={app.id} className="hover:bg-muted/50 cursor-pointer" onClick={() => navigate(app._source === 'applicant' ? applicantPath(app.id) : `/creators/${app.id}`)}>
                       <TableCell className="font-mono text-xs text-muted-foreground">{app.creator_id || '—'}</TableCell>
                        <TableCell className="font-medium">
                          <span className="inline-flex items-center gap-2">
                            {app.full_name}
                            {app.creator_type === 'Partner' && (
                              <Badge className="bg-amber-500 text-white hover:bg-amber-500 text-[10px] px-1.5 py-0">PARTNER</Badge>
                            )}
                          </span>
                        </TableCell>
                       <TableCell className="text-sm text-muted-foreground truncate max-w-[180px]">{app.email || '—'}</TableCell>
                       <TableCell className="max-w-[120px] truncate">
                          {app.social_handle && app.social_handle !== '—' ? (
                            <span className="text-xs">@{app.social_handle}</span>
                          ) : app.primary_social_link ? (
                            <a href={app.primary_social_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs truncate block">{app.primary_social_link}</a>
                          ) : '—'}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground max-w-[140px] truncate" title={app.city_country || ''}>{app.city_country || '—'}</TableCell>
                        <TableCell>{getStatusBadge(app.status)}</TableCell>
                        <TableCell className="font-mono text-sm">{app.creator_code || '—'}</TableCell>
                        <TableCell className="text-muted-foreground text-sm">{relativeTime(app.submitted_at)}</TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          {app.status === 'pending' && (
                            <div className="flex justify-end gap-2">
                              <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => handleApprove(app)}>Approve</Button>
                              <Button size="sm" variant="destructive" onClick={() => handleDisapprove(app)}>Disapprove</Button>
                            </div>
                          )}
                          {app.status === 'disapproved' && <span className="text-sm text-muted-foreground">Disapproved</span>}
                          {app.status === 'done' && <span className="text-sm text-muted-foreground">Complete</span>}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Mobile card view */}
            <div className="md:hidden space-y-3">
              {loading ? (
                <p className="text-center py-8 text-muted-foreground">Loading...</p>
              ) : paginated.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground">No applications found.</p>
              ) : (
                paginated.map((app) => (
                  <Card key={app.id} className="hover:bg-muted/50 cursor-pointer" onClick={() => navigate(app._source === 'applicant' ? applicantPath(app.id) : `/creators/${app.id}`)}>
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">{app.full_name}</p>
                          {app.creator_id && <p className="text-xs font-mono text-muted-foreground">{app.creator_id}</p>}
                          <p className="text-xs text-muted-foreground truncate">{app.email}</p>
                        </div>
                        {getStatusBadge(app.status)}
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        {app.social_handle && app.social_handle !== '—' ? (
                          <span>@{app.social_handle}</span>
                        ) : app.primary_social_link ? (
                          <a href={app.primary_social_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline truncate max-w-[150px]">{app.primary_social_link}</a>
                        ) : <span>No social</span>}
                        <span>{relativeTime(app.submitted_at)}</span>
                      </div>
                      {app.creator_code && (
                        <p className="font-mono text-sm font-semibold text-foreground">Code: {app.creator_code}</p>
                      )}
                      {app.status === 'pending' && (
                        <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                          <Button size="sm" className="flex-1 bg-green-600 hover:bg-green-700 text-xs" onClick={() => handleApprove(app)}>Approve</Button>
                          <Button size="sm" variant="destructive" className="flex-1 text-xs" onClick={() => handleDisapprove(app)}>Disapprove</Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between sm:justify-end space-x-2 py-4">
                <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                <div className="text-sm text-muted-foreground">Page {page} of {totalPages}</div>
                <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Codes to Add */}
        <div className="mt-8 sm:mt-12">
          <div className="flex items-center gap-3 mb-4 sm:mb-6">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Codes to Add</h2>
            <Badge variant="secondary" className="text-sm px-2 py-0.5">{codesToAdd.length}</Badge>
          </div>
          {codesToAdd.length === 0 ? (
            <Card className="bg-muted border-dashed">
              <CardContent className="flex items-center justify-center py-8 sm:py-12 text-muted-foreground text-sm sm:text-base">
                All caught up! No codes waiting to be created.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              <AnimatePresence>
                {codesToAdd.map(app => (
                  <motion.div key={app.id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }}>
                    <Card className="border-green-200 shadow-sm transition-all hover:shadow-md h-full">
                      <CardContent className="p-4 sm:p-6 space-y-3 sm:space-y-4 flex flex-col h-full">
                        <div className="flex-1">
                          <h3 className="text-lg sm:text-xl font-bold text-foreground">{app.full_name}</h3>
                          <p className="text-xs sm:text-sm text-muted-foreground mt-1 break-all">{app.email}</p>
                          <p className="text-xs sm:text-sm text-muted-foreground">{app.whatsapp_number}</p>
                          {app.dates_requested && <p className="text-xs sm:text-sm text-muted-foreground">{app.dates_requested}</p>}
                        </div>
                        <div className="bg-secondary rounded-lg p-3 sm:p-4 flex items-center justify-between">
                          <span className="font-mono text-xl sm:text-2xl font-bold tracking-tight text-foreground">{app.creator_code}</span>
                          <Button variant="ghost" size="icon" onClick={() => copyToClipboard(app.creator_code)}>
                            <Copy className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
                          </Button>
                        </div>
                        <Button className="w-full bg-green-600 hover:bg-green-700" onClick={() => handleMarkAsDone(app)}>
                          Mark as Done
                        </Button>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
        </>}

      </div>

      <AddPartnerDialog open={addPartnerOpen} onOpenChange={setAddPartnerOpen} onAdded={fetchApplicants} />
      <PartnerInviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      <PartnerDealDialog
        applicant={dealFor}
        open={!!dealFor}
        onOpenChange={(v) => { if (!v) setDealFor(null); }}
        onConfirm={approvePartnerWithDeal}
      />
    </div>
  );
}
