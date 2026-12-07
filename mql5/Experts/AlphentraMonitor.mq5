//+------------------------------------------------------------------+
//| Alphentra EA Monitor - MT5                                      |
//| Read-only chart/EA inventory reporter. No trading functions.     |
//+------------------------------------------------------------------+
#property strict
#property version   "1.00"
#property description "Reports attached MT5 Expert Advisors to the local Alphentra Bridge."

input int InpReportIntervalSeconds = 15;
input string InpBridgeUrl = "http://127.0.0.1:8765/api/ea-instances/sync";

string JsonEscape(const string value)
{
   string out="";
   for(int i=0;i<StringLen(value);i++)
   {
      ushort c=StringGetCharacter(value,i);
      if(c==34) out+="\\\"";
      else if(c==92) out+="\\\\";
      else if(c==10) out+="\\n";
      else if(c==13) out+="\\r";
      else if(c<32) out+=" ";
      else out+=ShortToString(c);
   }
   return out;
}

string TimeframeName(const ENUM_TIMEFRAMES timeframe)
{
   string value=EnumToString(timeframe);
   if(StringFind(value,"PERIOD_")==0) value=StringSubstr(value,7);
   return value;
}

void ReportInstances()
{
   string instances="[";
   int count=0;
   const string monitorName=MQLInfoString(MQL_PROGRAM_NAME);
   for(long chart=ChartFirst();chart!=-1 && count<100;chart=ChartNext(chart))
   {
      if((bool)ChartGetInteger(chart,CHART_IS_OBJECT)) continue;
      string expert=ChartGetString(chart,CHART_EXPERT_NAME);
      if(StringLen(expert)==0 || expert==monitorName) continue;
      if(count>0) instances+=",";
      instances+="{\"chart_id\":\""+IntegerToString(chart)+"\",";
      instances+="\"ea_name\":\""+JsonEscape(expert)+"\",";
      instances+="\"symbol\":\""+JsonEscape(ChartSymbol(chart))+"\",";
      instances+="\"timeframe\":\""+TimeframeName(ChartPeriod(chart))+"\"}";
      count++;
   }
   instances+="]";
   string terminalPath=TerminalInfoString(TERMINAL_PATH);
   string body="{\"terminal_path\":\""+JsonEscape(terminalPath)+"\",\"instances\":"+instances+"}";
   char data[],result[];
   string responseHeaders;
   int size=StringToCharArray(body,data,0,WHOLE_ARRAY,CP_UTF8);
   if(size>0) ArrayResize(data,size-1);
   string headers="Content-Type: application/json\r\n";
   ResetLastError();
   int status=WebRequest("POST",InpBridgeUrl,headers,5000,data,result,responseHeaders);
   if(status==-1)
      Print("Alphentra EA Monitor: WebRequest failed. Add http://127.0.0.1:8765 to MT5 Tools > Options > Expert Advisors > Allow WebRequest.");
   else if(status<200 || status>=300)
      Print("Alphentra EA Monitor: Bridge rejected report. HTTP ",status," ",CharArrayToString(result));
   else
      Print("Alphentra EA Monitor: reported ",count," attached EA(s).");
}

int OnInit()
{
   if(InpReportIntervalSeconds<5 || InpReportIntervalSeconds>300)
      return INIT_PARAMETERS_INCORRECT;
   EventSetTimer(InpReportIntervalSeconds);
   ReportInstances();
   Print("Alphentra EA Monitor started. Read-only reporting only.");
   return INIT_SUCCEEDED;
}

void OnTimer(){ReportInstances();}
void OnDeinit(const int reason){EventKillTimer();}
