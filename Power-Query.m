// Create a text parameter DataFolder ending with no path separator.
// Save this function as LoadSettlementCsv (new blank query, Advanced Editor).
(fileName as text, columnTypes as list) as table =>
let
    Source = Csv.Document(File.Contents(DataFolder & "\" & fileName),
        [Delimiter=",", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),
    Headers = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),
    Typed = Table.TransformColumnTypes(Headers,columnTypes,"en-IN")
in Typed

// Each expression below belongs in its own blank query:
// FactSimulation:
// = LoadSettlementCsv("fact_simulation.csv", {{"ScenarioKey", type text},{"PolicyKey", Int64.Type},{"Seed",Int64.Type},{"Instructions",Int64.Type},{"Missed",Int64.Type},{"MissedNotionalLakh",Int64.Type},{"MinCashLakh",Int64.Type},{"NotReadyMisses",Int64.Type},{"CashGateMisses",Int64.Type},{"StaffQueueMisses",Int64.Type},{"InServiceMisses",Int64.Type},{"FewerMissesVsFIFO",Int64.Type}})
// DimScenario:
// = LoadSettlementCsv("dim_scenario.csv", {{"ScenarioKey",type text},{"Scenario",type text},{"Analysts",Int64.Type},{"OpeningCashLakh",Int64.Type}})
// DimPolicy:
// = LoadSettlementCsv("dim_policy.csv", {{"PolicyKey",Int64.Type},{"Policy",type text}})
// ReplayInstructions (standalone):
// = LoadSettlementCsv("replay_instructions.csv", {{"id", type text},{"venue",type text},{"type",type text},{"booked",Int64.Type},{"ready",Int64.Type},{"start",Int64.Type},{"cutoff",Int64.Type},{"end",Int64.Type},{"cash",Int64.Type},{"value",Int64.Type},{"status",type text},{"reason",type text}})
