import pandas as pd, sys
f=sys.argv[1]; asof=pd.Timestamp(sys.argv[2]) if len(sys.argv)>2 else pd.Timestamp('2025-04-20')
end=asof+pd.Timedelta(days=1)  # end of day
x=pd.read_excel(f,sheet_name=None)
P=x['People'].drop_duplicates('person_id'); D=x['Daily Marketing'].drop_duplicates('activity_id')
I=x['Interest and Engagement'].drop_duplicates('interaction_id'); R=x['Registrations'].drop_duplicates('registration_id')
H=x['Registration History'].drop_duplicates('history_id'); C=x['Check-ins'].drop_duplicates('event_id')
print('dups', {k:len(v)-len(v.drop_duplicates(key)) for k,v,key in [('daily',x['Daily Marketing'],'activity_id'),('people',x['People'],'person_id'),('int',x['Interest and Engagement'],'interaction_id'),('reg',x['Registrations'],'registration_id'),('hist',x['Registration History'],'history_id'),('chk',x['Check-ins'],'event_id')]})
ext=set(P[P.person_type=='external'].person_id)
Pe=P[(P.person_type=='external')&(P.first_seen_at<end)]
print('identified ext',len(Pe), Pe.first_touch_source.value_counts().to_dict())
Re=R[R.person_id.isin(ext)&(R.registered_at<end)]
print('regs rows',len(Re),'distinct people',Re.person_id.nunique(),'nonext regs',len(R[~R.person_id.isin(ext)]))
Hh=H[H.effective_at<end].sort_values(['effective_at','history_id']).groupby('registration_id').tail(1)
Hh=Hh[Hh.registration_id.isin(Re.registration_id)]
print('status',Hh.status.value_counts().to_dict())
Cv=C[(C.result=='admitted')&(C.verification=='verified')&(C.occurred_at<end)&C.person_id.isin(ext)]
print('verified visitors',Cv.person_id.nunique())
Cv=Cv.assign(day=Cv.occurred_at.dt.date)
print('by day',Cv.groupby('day').person_id.nunique().to_dict(),'both', (Cv.groupby('person_id').day.nunique()==2).sum())
Dd=D[D.activity_date<end]
print('spend',Dd.marketing_spend_inr.sum())
T=x['Targets']; print(T[T.effective_at<end].tail(1).to_dict('records'))
# per campaign
Pc=Pe.groupby('first_campaign_id').person_id.nunique()
Rc=Re.groupby('campaign_id').person_id.nunique()
vis=Cv.drop_duplicates('person_id').merge(P[['person_id','first_campaign_id']],on='person_id')
Vc=vis.groupby('first_campaign_id').person_id.nunique()
Vc2=Cv.drop_duplicates('person_id').groupby(Cv.drop_duplicates('person_id').campaign_id.fillna('NONE')).person_id.nunique()
S=Dd.groupby('campaign_id').marketing_spend_inr.sum()
conf=Hh[Hh.status=='confirmed'].groupby('campaign_id').registration_id.nunique()
opt=I[(I.event_type=='opted_out')&(I.occurred_at<end)].groupby('campaign_id').person_id.nunique()
df=pd.DataFrame({'people':Pc,'regs':Rc,'confirmed':conf,'visitors_firsttouch':Vc,'visitors_chkcamp':Vc2,'spend':S,'optout':opt})
df['cpa']=df.spend/df.visitors_firsttouch
print(df.to_string())
print('check-in campaign vs reg campaign mismatch', (C.merge(R[['registration_id','campaign_id']],on='registration_id',how='left',suffixes=('','_r')).pipe(lambda d:(d.campaign_id!=d.campaign_id_r)&d.registration_id.notna()).sum()))
print('reg campaign vs first campaign mismatch', (R.merge(P[['person_id','first_campaign_id']],on='person_id').pipe(lambda d:(d.campaign_id!=d.first_campaign_id)).sum()))
print('regs per person max', R.groupby('person_id').size().max())
print('neg spend rows', (D.marketing_spend_inr<0).sum(), D[D.platform=='marketing ledger adjustment'][['activity_date','campaign_id','marketing_spend_inr']].to_dict('records'))
print('daily range',D.activity_date.min(),D.activity_date.max())
print('checkin nonext', C[~C.person_id.isin(ext)].groupby(C.person_id.map(P.set_index('person_id').person_type)).size().to_dict())
print('checkins with empty person', C.person_id.isna().sum())
