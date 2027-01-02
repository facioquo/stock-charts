namespace WebApi.Services;

public static class Metadata
{
    public static IEnumerable<IndicatorListing> IndicatorListing(string baseUrl)
        => [.. ChartListings(baseUrl).Select(LibraryCatalog.Build).OrderBy(static x => x.Name, StringComparer.OrdinalIgnoreCase)];

    /// <summary>
    /// How the demo charts each library listing, in alphabetical order. <see cref="LibraryCatalog"/>
    /// supplies whatever a listing leaves unset.
    /// </summary>
    /// <param name="baseUrl">The public API origin each listing's endpoint is built on.</param>
    internal static List<ChartListing> ChartListings(string baseUrl)
        => [
            new() {
                Uiid = "ADL",
                LegendTemplate = "ADL",
                Endpoint = $"{baseUrl}/ADL/",
                Results = [
                    new() {
                        TooltipTemplate = "ADL",
                        DataName = "adl",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ALMA",
                LegendTemplate = "ALMA([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/ALMA/",
                Results = [
                    new() {
                        TooltipTemplate = "ALMA([P1],[P2],[P3])",
                        DataName = "alma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "AROON UP/DOWN",
                LegendTemplate = "AROON([P1]) Up/Down",
                Endpoint = $"{baseUrl}/AROON/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 70,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "solid"
                        },
                        new() {
                            Value = 50,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        },
                        new() {
                            Value = 30,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "solid"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Aroon Up",
                        DataName = "aroonUp",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Aroon Down",
                        DataName = "aroonDown",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Name = "Aroon Oscillator",
                Uiid = "AROON OSC",
                LegendTemplate = "AROON([P1]) Oscillator",
                Endpoint = $"{baseUrl}/AROON/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "AROON([P1]) Oscillator",
                        DataName = "oscillator",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "ATR Trailing Stop (Close offset)",
                Uiid = "ATR-STOP-CLOSE",
                LegendTemplate = "ATR-STOP([P1],[P2],CLOSE)",
                Endpoint = $"{baseUrl}/ATR-STOP-CLOSE/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "ATR-STOP([P1],[P2],CLOSE) Buy Stop",
                        DataName = "buyStop",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "ATR-STOP([P1],[P2],CLOSE) Sell Stop",
                        DataName = "sellStop",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Name = "ATR Trailing Stop (High/Low offset)",
                Uiid = "ATR-STOP-HL",
                LegendTemplate = "ATR-STOP([P1],[P2],HIGH/LOW)",
                Endpoint = $"{baseUrl}/ATR-STOP-HL/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "ATR-STOP([P1],[P2],HIGH/LOW) Buy Stop",
                        DataName = "buyStop",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "ATR-STOP([P1],[P2],HIGH/LOW) Sell Stop",
                        DataName = "sellStop",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "ADX",
                LegendTemplate = "ADX([P1])",
                Endpoint = $"{baseUrl}/ADX/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 40,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        },
                        new() {
                            Value = 20,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "ADX([P1])",
                        DataName = "adx",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "DI+([P1])",
                        DataName = "pdi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "DI-([P1])",
                        DataName = "mdi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "ADXR([P1])",
                        DataName = "adxr",
                        LineType = "solid",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardGrayTransparent
                    }
                ]
            },

            new ChartListing {
                Uiid = "ATR",
                LegendTemplate = "ATR([P1])",
                Endpoint = $"{baseUrl}/ATR/",
                Results = [
                    new() {
                        TooltipTemplate = "ATR([P1])",
                        DataName = "atr",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Average True Range (ATR) Percent",
                Uiid = "ATRP",
                LegendTemplate = "ATR([P1]) %",
                Endpoint = $"{baseUrl}/ATR/",
                Results = [
                    new() {
                        TooltipTemplate = "ATR([P1]) %",
                        DataName = "atrp",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "AO",
                LegendTemplate = "AO([P1],[P2])",
                Endpoint = $"{baseUrl}/AWESOME/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "AO([P1],[P2])",
                        DataName = "oscillator",
                        LineType = "bar",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "BOP",
                LegendTemplate = "BOP([P1])",
                Endpoint = $"{baseUrl}/BOP/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "BOP([P1])",
                        DataName = "bop",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "BETA",
                LegendTemplate = "BETA([P1])",
                Endpoint = $"{baseUrl}/BETA/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 1,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Beta",
                        DataName = "beta",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Beta+",
                        DataName = "betaUp",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Beta-",
                        DataName = "betaDown",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "BB",
                LegendTemplate = "BB([P1],[P2])",
                Endpoint = $"{baseUrl}/BB/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "BB([P1],[P2]) Upper Band",
                        DataName = "upperBand",
                        LineType = "solid",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange,
                        Fill = new ChartFill {
                            Target = "+2",
                            ColorAbove = ChartColors.DarkGrayTransparent,
                            ColorBelow = ChartColors.DarkGrayTransparent
                        }
                    },
                    new() {
                        TooltipTemplate = "BB([P1],[P2]) Centerline",
                        DataName = "sma",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange
                    },
                    new() {
                        TooltipTemplate = "BB([P1],[P2]) Lower Band",
                        DataName = "lowerBand",
                        LineType = "solid",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Name = "Bollinger Bands® %B",
                Uiid = "BB-PCTB",
                LegendTemplate = "BB([P1],[P2]) %B",
                Endpoint = $"{baseUrl}/BB/",
                Category = "oscillator",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 1,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "BB([P1],[P2]) %B",
                        DataName = "percentB",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue,
                    }
                ]
            },

            new ChartListing {
                Uiid = "CMF",
                LegendTemplate = "CMF([P1])",
                Endpoint = $"{baseUrl}/CMF/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Chaikin Money Flow",
                        DataName = "cmf",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "CHAIKIN",
                LegendTemplate = "CHAIKIN([P1],[P2])",
                Endpoint = $"{baseUrl}/CHAIKIN/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "CHAIKIN([P1],[P2])",
                        DataName = "oscillator",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "CMO",
                LegendTemplate = "CMO([P1])",
                Endpoint = $"{baseUrl}/CMO/",
                Results = [
                    new() {
                        TooltipTemplate = "CMO([P1])",
                        DataName = "cmo",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Chandelier Exit (long)",
                Uiid = "CHEXIT-LONG",
                LegendTemplate = "CHANDELIER([P1],[P2],LONG)",
                Endpoint = $"{baseUrl}/CHEXIT-LONG/",
                Results = [
                    new() {
                        TooltipTemplate = "CHANDELIER([P1],[P2],LONG)",
                        DataName = "chandelierExit",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Name = "Chandelier Exit (short)",
                Uiid = "CHEXIT-SHORT",
                LegendTemplate = "CHANDELIER([P1],[P2],SHORT)",
                Endpoint = $"{baseUrl}/CHEXIT-SHORT/",
                Results = [
                    new() {
                        TooltipTemplate = "CHANDELIER([P1],[P2],SHORT)",
                        DataName = "chandelierExit",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Uiid = "CHOP",
                LegendTemplate = "CHOP([P1])",
                Endpoint = $"{baseUrl}/CHOP/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 61.8,
                            Color = ChartColors.DarkGrayTransparent,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdRed
                            }
                        },
                        new() {
                            Value = 38.2,
                            Color = ChartColors.DarkGrayTransparent,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdGreen,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Choppiness",
                        DataName = "chop",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "CCI",
                LegendTemplate = "CCI([P1])",
                Endpoint = $"{baseUrl}/CCI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 100,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+3",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 0,
                            Color = ChartColors.DarkGrayTransparent,
                            Style = "dash",
                            Fill = null
                        },
                        new() {
                            Value = -100,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "CCI([P1])",
                        DataName = "cci",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "CRSI",
                LegendTemplate = "CRSI([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/CRSI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 90,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 10,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "CRSI([P1],[P2],[P3])",
                        DataName = "connorsRsi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            // Correlation (-1 to 1) and R² (0 to 1) have no units, so they can share a y-axis.
            new ChartListing {
                Name = "Correlation (vs SPY)",
                Uiid = "CORRELATION",
                LegendTemplate = "CORRELATION([P1])",
                Endpoint = $"{baseUrl}/CORRELATION/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        // Above zero tracks the benchmark, below inverts it.
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Correlation",
                        DataName = "correlation",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "R-Squared",
                        DataName = "rSquared",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "DPO",
                LegendTemplate = "DPO([P1])",
                Endpoint = $"{baseUrl}/DPO/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "DPO([P1])",
                        DataName = "dpo",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "DOJI",
                LegendTemplate = "DOJI([P1]%)",
                Endpoint = $"{baseUrl}/DOJI/",
                ChartType = "overlay",
                Results = [
                    new() {
                        TooltipTemplate = "DOJI([P1]%)",
                        DisplayName = "Doji",
                        DataName = "price",
                        LineType = "pointer",
                        LineWidth = 8,
                        DefaultColor = ChartColors.DarkGray
                    }
                ]
            },

            new ChartListing {
                Name = "Dominant Cycle Periods",
                Uiid = "DCPERIOD",
                LegendTemplate = "DC PERIODS",
                Endpoint = $"{baseUrl}/HTL/",
                Category = "price-characteristic",
                ChartConfig = new ChartConfig {
                    MinimumYAxis = 0
                },
                Results = [
                    new() {
                        TooltipTemplate = "DC PERIODS",
                        DataName = "dcPeriods",
                        LineType = "bar",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "DONCHIAN",
                LegendTemplate = "DONCHIAN([P1])",
                Endpoint = $"{baseUrl}/DONCHIAN/",
                Order = Order.BehindPrice,
                Results = MetadataHelpers.GetPriceBandResults("DONCHIAN", ChartColors.StandardOrange)
            },

            new ChartListing {
                Uiid = "DEMA",
                LegendTemplate = "DEMA([P1])",
                Endpoint = $"{baseUrl}/DEMA/",
                Results = [
                    new() {
                        TooltipTemplate = "DEMA([P1])",
                        DataName = "dema",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "DYN",
                LegendTemplate = "DYNAMIC([P1])",
                Endpoint = $"{baseUrl}/DYN/",
                Results = [
                    new() {
                        TooltipTemplate = "DYNAMIC([P1])",
                        DataName = "dynamic",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ELDER-RAY",
                LegendTemplate = "ELDER-RAY([P1])",
                Endpoint = $"{baseUrl}/ELDER-RAY/",
                Results = [
                    new() {
                        TooltipTemplate = "Bull Power",
                        DataName = "bullPower",
                        LineType = "bar",
                        Stack = "eray",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Bear Power",
                        DataName = "bearPower",
                        LineType = "bar",
                        Stack = "eray",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "EPMA",
                LegendTemplate = "EPMA([P1])",
                Endpoint = $"{baseUrl}/EPMA/",
                Results = [
                    new() {
                        TooltipTemplate = "EPMA([P1])",
                        DataName = "epma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "EMA",
                LegendTemplate = "EMA([P1])",
                Endpoint = $"{baseUrl}/EMA/",
                Results = [
                    new() {
                        TooltipTemplate = "EMA([P1])",
                        DataName = "ema",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "FISHER",
                LegendTemplate = "FISHER([P1])",
                Endpoint = $"{baseUrl}/FISHER/",
                Results = [
                    new() {
                        TooltipTemplate = "Fisher Transform",
                        DataName = "fisher",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Trigger",
                        DataName = "trigger",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "FORCE",
                LegendTemplate = "FORCE([P1])",
                Endpoint = $"{baseUrl}/FORCE/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "FORCE([P1])",
                        DataName = "forceIndex",
                        LineType = "bar",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "FRACTAL",
                LegendTemplate = "FRACTAL([P1])",
                Endpoint = $"{baseUrl}/FRACTAL/",
                Results = [
                    new() {
                        TooltipTemplate = "Fractal Bull ([P1])",
                        DataName = "fractalBull",
                        LineType = "dots",
                        LineWidth = 3,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Fractal Bear ([P1])",
                        DataName = "fractalBear",
                        LineType = "dots",
                        LineWidth = 3,
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "FCB",
                LegendTemplate = "FCB([P1])",
                Endpoint = $"{baseUrl}/FCB/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "Upper Band",
                        DataName = "upperBand",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "FCB([P1]) Lower Band",
                        DataName = "lowerBand",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "GATOR",
                LegendTemplate = "GATOR",
                Endpoint = $"{baseUrl}/GATOR/",
                Results = [
                    new() {
                        TooltipTemplate = "Upper",
                        DataName = "upper",
                        LineType = "bar",
                        Stack = "gator",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Lower",
                        DataName = "lower",
                        LineType = "bar",
                        Stack = "gator",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "HEIKIN-ASHI",
                LegendTemplate = "HEIKIN-ASHI",
                Endpoint = $"{baseUrl}/HEIKIN-ASHI/",
                // The client hides the price candles while a candle overlay shows: the two sit at nearly the
                // same prices and would cover each other.
                Results = [
                    new() {
                        TooltipTemplate = "HEIKIN-ASHI",
                        // The "candle" line type reads open, high, low, and close from each row.
                        DataName = "close",
                        LineType = "candle",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "HT Trendline",
                LegendTemplate = "HT TRENDLINE",
                Endpoint = $"{baseUrl}/HTL/",
                Results = [
                    new() {
                        TooltipTemplate = "HT Trendline",
                        DataName = "trendline",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "HT Smooth Price",
                        DataName = "smoothPrice",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Uiid = "HMA",
                LegendTemplate = "HMA([P1])",
                Endpoint = $"{baseUrl}/HMA/",
                Results = [
                    new() {
                        TooltipTemplate = "HMA([P1])",
                        DataName = "hma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "HURST",
                LegendTemplate = "HURST([P1])",
                Endpoint = $"{baseUrl}/HURST/",
                ChartConfig = new ChartConfig {
                    MinimumYAxis = 0,
                    MaximumYAxis = 1,

                    Thresholds =
                    [
                        new() {
                            Value = 0.5,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "HURST([P1])",
                        DataName = "hurstExponent",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ICHIMOKU",
                LegendTemplate = "ICHIMOKU([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/ICHIMOKU/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "ICHIMOKU([P1],[P2],[P3] Tenkan-sen",
                        DataName = "tenkanSen",
                        LineType = "solid",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardBlue,
                    },
                    new() {
                        TooltipTemplate = "ICHIMOKU([P1],[P2],[P3] Kijun-sen",
                        DataName = "kijunSen",
                        LineType = "solid",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardPurple,
                    },
                    new() {
                        TooltipTemplate = "ICHIMOKU([P1],[P2],[P3] Chikou span",
                        DataName = "chikouSpan",
                        LineType = "solid",
                        LineWidth = 2,
                        DefaultColor = ChartColors.DarkGray,
                    },
                    new() {
                        TooltipTemplate = "ICHIMOKU([P1],[P2],[P3] Senkou span A",
                        DataName = "senkouSpanA",
                        LineType = "solid",
                        LineWidth = 1.5f,
                        DefaultColor = ChartColors.ThresholdGreen,
                    },
                    new() {
                        TooltipTemplate = "ICHIMOKU([P1],[P2],[P3] Senkou span B",
                        DataName = "senkouSpanB",
                        LineType = "solid",
                        LineWidth = 1.5f,
                        DefaultColor = ChartColors.ThresholdRed,
                        Fill = new ChartFill {
                            Target = "-1",
                            ColorAbove = ChartColors.ThresholdRedTransparent,
                            ColorBelow = ChartColors.ThresholdGreenTransparent
                        }
                    }
                ]
            },

            new ChartListing {
                Uiid = "KAMA",
                LegendTemplate = "KAMA([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/KAMA/",
                Results = [
                    new() {
                        TooltipTemplate = "KAMA([P1],[P2],[P3])",
                        DataName = "kama",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "KELTNER",
                LegendTemplate = "KELTNER([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/KELTNER/",
                Order = Order.BehindPrice,
                Results = MetadataHelpers.GetPriceBandResults("KELTNER", ChartColors.StandardOrange)
            },

            new ChartListing {
                Uiid = "KVO",
                LegendTemplate = "KVO([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/KVO/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "KVO([P1],[P2],[P3])",
                        DataName = "oscillator",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "KVO Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Name = "Linear Regression",
                Uiid = "LINEAR",
                LegendTemplate = "LINEAR([P1])",
                Endpoint = $"{baseUrl}/SLOPE/",
                Results = [
                    new() {
                        TooltipTemplate = "LINEAR([P1])",
                        DataName = "line",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "MARUBOZU",
                LegendTemplate = "MARUBOZU([P1]%)",
                Endpoint = $"{baseUrl}/MARUBOZU/",
                ChartType = "overlay",
                Results = [
                    new() {
                        DisplayName = "Marubozu",
                        TooltipTemplate = "MARUBOZU([P1]%)",
                        DataName = "price",
                        LineType = "pointer",
                        LineWidth = 8,
                        DefaultColor = ChartColors.DarkGray
                    }
                ]
            },

            new ChartListing {
                Uiid = "MAMA",
                LegendTemplate = "MAMA([P1],[P2])",
                Endpoint = $"{baseUrl}/MAMA/",
                Results = [
                    new() {
                        TooltipTemplate = "MAMA([P1],[P2])",
                        DataName = "mama",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "FAMA([P1],[P2])",
                        DataName = "fama",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "MFI",
                LegendTemplate = "MFI([P1])",
                Endpoint = $"{baseUrl}/MFI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 80,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 20,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "MFI([P1])",
                        DataName = "mfi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "MACD",
                LegendTemplate = "MACD([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/MACD/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.DarkGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "MACD",
                        DataName = "macd",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Histogram",
                        DataName = "histogram",
                        LineType = "bar",
                        DefaultColor = ChartColors.StandardGrayTransparent
                    }
                ]
            },

            new ChartListing {
                Uiid = "MA-ENV",
                LegendTemplate = "MA-ENV([P1],[P2]%)",
                Endpoint = $"{baseUrl}/MA-ENV/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "MA-ENV([P1],[P2]%) Upper",
                        DataName = "upperEnvelope",
                        LineType = "solid",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange,
                        Fill = new ChartFill {
                            Target = "+2",
                            ColorAbove = ChartColors.DarkGrayTransparent,
                            ColorBelow = ChartColors.DarkGrayTransparent
                        }
                    },
                    new() {
                        TooltipTemplate = "MA-ENV([P1],[P2]%) Center",
                        DataName = "centerline",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange
                    },
                    new() {
                        TooltipTemplate = "MA-ENV([P1],[P2]%) Lower",
                        DataName = "lowerEnvelope",
                        LineType = "solid",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Uiid = "OBV",
                LegendTemplate = "OBV",
                Endpoint = $"{baseUrl}/OBV/",
                Results = [
                    new() {
                        TooltipTemplate = "OBV",
                        DataName = "obv",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "PSAR",
                LegendTemplate = "PSAR([P1],[P2])",
                Endpoint = $"{baseUrl}/PSAR/",

                Results = [
                    new() {
                        TooltipTemplate = "PSAR([P1],[P2])",
                        DataName = "sar",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardPurple
                    }
                ]
            },

            new ChartListing {
                Uiid = "PVO",
                LegendTemplate = "PVO([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/PVO/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "PVO([P1],[P2],[P3])",
                        DataName = "pvo",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "PVO Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "PVO Histogram",
                        DataName = "histogram",
                        LineType = "bar",
                        DefaultColor = ChartColors.StandardGrayTransparent
                    }
                ]
            },

            new ChartListing {
                Name = "Pivot Points (month)",
                Uiid = "PIVOT-POINTS",
                LegendTemplate = "PIVOT POINTS(MONTH)",
                Endpoint = $"{baseUrl}/PIVOT-POINTS/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "Resistance 3",
                        DataName = "r3",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Resistance 2",
                        DataName = "r2",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Resistance 1",
                        DataName = "r1",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Pivot Point",
                        DataName = "pp",
                        LineType = "solid",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.DarkGray
                    },
                    new() {
                        TooltipTemplate = "Support 1",
                        DataName = "s1",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Support 2",
                        DataName = "s2",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Support 3",
                        DataName = "s3",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "step",
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "PIVOTS",
                LegendTemplate = "PIVOTS([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/PIVOTS/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "High Point",
                        DataName = "highPoint",
                        LineType = "dots",
                        LineWidth = 3,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Low Point",
                        DataName = "lowPoint",
                        LineType = "dots",
                        LineWidth = 3,
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "High Trend Line",
                        DataName = "highLine",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Low Trend Line",
                        DataName = "lowLine",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "PMO",
                LegendTemplate = "PMO([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/PMO/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "PMO([P1],[P2],[P3])",
                        DataName = "pmo",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "PMO Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            // Charts the percent change, not the raw ratio, whose level depends on both securities' prices.
            new ChartListing {
                Name = "Price Relative Strength (vs SPY)",
                Uiid = "PRS",
                LegendTemplate = "PRS([P1])",
                Endpoint = $"{baseUrl}/PRS/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        // Above zero outperforms the benchmark over the lookback.
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "PRS %",
                        DataName = "prsPercent",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Median Price (HL2)",
                Uiid = "HL2",
                LegendTemplate = "HL2",
                Endpoint = $"{baseUrl}/HL2/",
                Results = [
                    new() {
                        DisplayName = "HL2",
                        TooltipTemplate = "HL2",
                        DataName = "value",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Typical Price (HLC3)",
                Uiid = "HLC3",
                LegendTemplate = "HLC3",
                Endpoint = $"{baseUrl}/HLC3/",
                Results = [
                    new() {
                        DisplayName = "HLC3",
                        TooltipTemplate = "HLC3",
                        DataName = "value",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Open-Close Average (OC2)",
                Uiid = "OC2",
                LegendTemplate = "OC2",
                Endpoint = $"{baseUrl}/OC2/",
                Results = [
                    new() {
                        DisplayName = "OC2",
                        TooltipTemplate = "OC2",
                        DataName = "value",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Open-High-Low Average (OHL3)",
                Uiid = "OHL3",
                LegendTemplate = "OHL3",
                Endpoint = $"{baseUrl}/OHL3/",
                Results = [
                    new() {
                        DisplayName = "OHL3",
                        TooltipTemplate = "OHL3",
                        DataName = "value",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Average Price (OHLC4)",
                Uiid = "OHLC4",
                LegendTemplate = "OHLC4",
                Endpoint = $"{baseUrl}/OHLC4/",
                Results = [
                    new() {
                        DisplayName = "OHLC4",
                        TooltipTemplate = "OHLC4",
                        DataName = "value",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ROC",
                LegendTemplate = "ROC([P1])",
                Endpoint = $"{baseUrl}/ROC/",
                Results = [
                    new() {
                        TooltipTemplate = "ROC([P1])",
                        DataName = "roc",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ROCWB",
                LegendTemplate = "ROCWB([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/ROCWB/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "ROCWB([P1],[P2],[P3])",
                        DataName = "roc",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "ROCWB EMA",
                        DataName = "rocEma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardOrange
                    },
                    new() {
                        TooltipTemplate = "ROCWB Upper Band",
                        DataName = "upperBand",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "ROCWB Lower Band",
                        DataName = "lowerBand",
                        LineType = "dash",
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "RSI",
                LegendTemplate = "RSI([P1])",
                Endpoint = $"{baseUrl}/RSI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 70,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 30,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "RSI([P1])",
                        DataName = "rsi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ROLLING-PIVOTS",
                LegendTemplate = "ROLLING PIVOTS([P1],[P2])",
                Endpoint = $"{baseUrl}/ROLLING-PIVOTS/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "Resistance 3",
                        DataName = "r3",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Resistance 2",
                        DataName = "r2",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Resistance 1",
                        DataName = "r1",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Pivot Point",
                        DataName = "pp",
                        LineType = "solid",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Support 1",
                        DataName = "s1",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Support 2",
                        DataName = "s2",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "Support 3",
                        DataName = "s3",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Uiid = "STC",
                LegendTemplate = "STC([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/STC/",
                ChartConfig = new ChartConfig {
                    MinimumYAxis = 0,
                    MaximumYAxis = 100,

                    Thresholds =
                    [
                        new() {
                            Value = 75,
                            Color = ChartColors.ThresholdGreen,
                            Style = "solid",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 25,
                            Color = ChartColors.ThresholdRed,
                            Style = "solid",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Schaff Trend Cycle",
                        DataName = "stc",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "SMA",
                LegendTemplate = "SMA([P1])",
                Endpoint = $"{baseUrl}/SMA/",
                Results = [
                    new() {
                        TooltipTemplate = "SMA([P1])",
                        DataName = "sma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            // One listing per error metric: MAD (dollars), MSE (dollars²), and MAPE (fraction) would flatten
            // each other on a shared axis.
            new ChartListing {
                Name = "SMA Error Analysis (MAD)",
                Uiid = "SMA-MAD",
                LegendTemplate = "SMA-MAD([P1])",
                Endpoint = $"{baseUrl}/SMA-ANALYSIS/",
                Results = [
                    new() {
                        TooltipTemplate = "SMA-MAD([P1])",
                        DataName = "mad",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "SMA Error Analysis (MAPE)",
                Uiid = "SMA-MAPE",
                LegendTemplate = "SMA-MAPE([P1])",
                Endpoint = $"{baseUrl}/SMA-ANALYSIS/",
                Results = [
                    new() {
                        TooltipTemplate = "SMA-MAPE([P1])",
                        DataName = "mape",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "SMA Error Analysis (MSE)",
                Uiid = "SMA-MSE",
                LegendTemplate = "SMA-MSE([P1])",
                Endpoint = $"{baseUrl}/SMA-ANALYSIS/",
                Results = [
                    new() {
                        TooltipTemplate = "SMA-MSE([P1])",
                        DataName = "mse",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "SLOPE",
                LegendTemplate = "SLOPE([P1])",
                Endpoint = $"{baseUrl}/SLOPE/",
                Results = [
                    new() {
                        TooltipTemplate = "SLOPE([P1])",
                        DataName = "slope",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "SMMA",
                LegendTemplate = "SMMA([P1])",
                Endpoint = $"{baseUrl}/SMMA/",
                Results = [
                    new() {
                        TooltipTemplate = "SMMA([P1])",
                        DataName = "smma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Standard Deviation (absolute)",
                Uiid = "STDEV",
                LegendTemplate = "STDEV([P1])",
                Endpoint = $"{baseUrl}/STDEV/",
                Results = [
                    new() {
                        TooltipTemplate = "STDEV([P1])",
                        DataName = "stdDev",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Name = "Standard Deviation (Z-Score)",
                Uiid = "STDEV-ZSCORE",
                LegendTemplate = "STDEV-ZSCORE([P1])",
                Endpoint = $"{baseUrl}/STDEV/",
                Results = [
                    new() {
                        TooltipTemplate = "Z-Score([P1])",
                        DataName = "zScore",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "STDEV-CH",
                LegendTemplate = "STDEV-CH([P1],[P2])",
                Endpoint = $"{baseUrl}/STDEV-CH/",
                Order = Order.BehindPrice,
                Results = [
                    new() {
                        TooltipTemplate = "STDEV-CH Upper",
                        DataName = "upperChannel",
                        LineType = "solid",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "slope",
                        DefaultColor = ChartColors.StandardOrange,
                        Fill = new ChartFill {
                            Target = "+2",
                            ColorAbove = ChartColors.DarkGrayTransparent,
                            ColorBelow = ChartColors.DarkGrayTransparent
                        }
                    },
                    new() {
                        TooltipTemplate = "STDEV-CH Centerline",
                        DataName = "centerline",
                        LineType = "dash",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "slope",
                        DefaultColor = ChartColors.StandardOrange
                    },
                    new() {
                        TooltipTemplate = "STDEV-CH Lower",
                        DataName = "lowerChannel",
                        LineType = "solid",
                        LineWidth = 1,
                        Segmented = true,
                        SegmentMode = "slope",
                        DefaultColor = ChartColors.StandardOrange
                    }
                ]
            },

            new ChartListing {
                Uiid = "STARC",
                LegendTemplate = "STARC([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/STARC/",
                Order = Order.BehindPrice,
                Results = MetadataHelpers.GetPriceBandResults("STARC", ChartColors.StandardOrange)
            },

            new ChartListing {
                Uiid = "SMI",
                LegendTemplate = "SMI([P1],[P2],[P3],[P4])",
                Endpoint = $"{baseUrl}/SMI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 40,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = -40,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "SMI",
                        DataName = "smi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "STO",
                LegendTemplate = "STOCH %K([P1]) %D([P2])",
                Endpoint = $"{baseUrl}/STO/",
                ChartType = "oscillator",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 80,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 20,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        DisplayName = "%K",
                        TooltipTemplate = "STO %K([P1])",
                        DataName = "k",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        DisplayName = "%D",
                        TooltipTemplate = "STO %D([P2])",
                        DataName = "d",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "STOCHRSI",
                LegendTemplate = "STOCH-RSI ([P1],[P2],[P3],[P4])",
                Endpoint = $"{baseUrl}/STORSI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 80,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 20,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "StochRSI Oscillator",
                        DataName = "stochRsi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Signal line",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "SUPERTREND",
                LegendTemplate = "SUPERTREND([P1],[P2])",
                Endpoint = $"{baseUrl}/SUPERTREND/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "SUPERTREND([P1],[P2]) Upper Band",
                        DataName = "upperBand",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "SUPERTREND([P1],[P2]) Lower Band",
                        DataName = "lowerBand",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "SUPERTREND([P1],[P2]) Transition Line",
                        DataName = "superTrend",
                        LineType = "dash",
                        LineWidth = 1,
                        DefaultColor = ChartColors.DarkGrayTransparent
                    }
                ]
            },

            new ChartListing {
                Uiid = "T3",
                LegendTemplate = "T3([P1],[P2])",
                Endpoint = $"{baseUrl}/T3/",
                Results = [
                    new() {
                        TooltipTemplate = "T3([P1],[P2])",
                        DataName = "t3",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "TEMA",
                LegendTemplate = "TEMA([P1])",
                Endpoint = $"{baseUrl}/TEMA/",
                Results = [
                    new() {
                        TooltipTemplate = "TEMA([P1])",
                        DataName = "tema",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "TRIX",
                LegendTemplate = "TRIX([P1])",
                Endpoint = $"{baseUrl}/TRIX/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 0,
                            Color = ChartColors.ThresholdGrayTransparent,
                            Style = "dash"
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "TRIX([P1])",
                        DataName = "trix",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "TR",
                LegendTemplate = "TR",
                Endpoint = $"{baseUrl}/TR/",
                Results = [
                    new() {
                        TooltipTemplate = "TR",
                        DataName = "tr",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "TSI",
                LegendTemplate = "TSI([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/TSI/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 25,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = -25,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "TSI([P1],[P2],[P3])",
                        DataName = "tsi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "TSI Signal",
                        DataName = "signal",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "ULCER",
                LegendTemplate = "ULCER([P1])",
                Endpoint = $"{baseUrl}/ULCER/",
                Results = [
                    new() {
                        TooltipTemplate = "UI([P1])",
                        DataName = "ulcerIndex",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ULTIMATE",
                LegendTemplate = "ULTIMATE([P1],[P2],[P3])",
                Endpoint = $"{baseUrl}/ULTIMATE/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = 70,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = 30,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "ULTIMATE([P1],[P2],[P3])",
                        DataName = "ultimate",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "VOL-STOP",
                LegendTemplate = "VOL-STOP([P1],[P2])",
                Endpoint = $"{baseUrl}/VOL-STOP/",
                Order = Order.Front,
                Results = [
                    new() {
                        TooltipTemplate = "VOL-STOP([P1],[P2]) Upper Band",
                        DataName = "upperBand",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "VOL-STOP([P1],[P2]) Lower Band",
                        DataName = "lowerBand",
                        LineType = "dots",
                        LineWidth = 2,
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            // The name says the anchor is the first visible bar, not each session's start.
            new ChartListing {
                Name = "Volume Weighted Average Price (visible range)",
                Uiid = "VWAP",
                LegendTemplate = "VWAP (visible range)",
                Endpoint = $"{baseUrl}/VWAP/",
                Results = [
                    new() {
                        DisplayName = "VWAP (visible range)",
                        TooltipTemplate = "VWAP (visible range)",
                        DataName = "vwap",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "VWMA",
                LegendTemplate = "VWMA([P1])",
                Endpoint = $"{baseUrl}/VWMA/",
                Results = [
                    new() {
                        TooltipTemplate = "VWMA([P1])",
                        DataName = "vwma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "VORTEX",
                LegendTemplate = "VORTEX([P1])",
                Endpoint = $"{baseUrl}/VORTEX/",
                Results = [
                    new() {
                        TooltipTemplate = "VI+",
                        DataName = "pvi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    },
                    new() {
                        TooltipTemplate = "VI-",
                        DataName = "nvi",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    }
                ]
            },

            new ChartListing {
                Uiid = "WMA",
                LegendTemplate = "WMA([P1])",
                Endpoint = $"{baseUrl}/WMA/",
                Results = [
                    new() {
                        TooltipTemplate = "WMA([P1])",
                        DataName = "wma",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "WILLIAMSR",
                LegendTemplate = "Williams %R([P1])",
                Endpoint = $"{baseUrl}/WILLIAMSR/",
                ChartConfig = new ChartConfig {
                    Thresholds =
                    [
                        new() {
                            Value = -20,
                            Color = ChartColors.ThresholdRed,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+2",
                                ColorAbove = "transparent",
                                ColorBelow = ChartColors.ThresholdGreen
                            }
                        },
                        new() {
                            Value = -80,
                            Color = ChartColors.ThresholdGreen,
                            Style = "dash",
                            Fill = new ChartFill {
                                Target = "+1",
                                ColorAbove = ChartColors.ThresholdRed,
                                ColorBelow = "transparent"
                            }
                        }
                    ]
                },
                Results = [
                    new() {
                        TooltipTemplate = "Williams %R([P1])",
                        DataName = "williamsR",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    }
                ]
            },

            new ChartListing {
                Uiid = "ALLIGATOR",
                LegendTemplate = "ALLIGATOR([P1],[P2],[P3],[P4],[P5],[P6])",
                Endpoint = $"{baseUrl}/ALLIGATOR/",
                Results = [
                    new() {
                        TooltipTemplate = "Jaw([P1]/[P2])",
                        DataName = "jaw",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "Teeth([P3]/[P4])",
                        DataName = "teeth",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardRed
                    },
                    new() {
                        TooltipTemplate = "Lips([P4]/[P5])",
                        DataName = "lips",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardGreen
                    }
                ]
            },

            new ChartListing {
                Name = "Zig Zag (close)",
                Uiid = "ZIGZAG-CL",
                LegendTemplate = "ZIGZAG([P1]% CLOSE)",
                Endpoint = $"{baseUrl}/ZIGZAG-CLOSE/",
                Results = [
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% CLOSE)",
                        DataName = "zigZag",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% CLOSE) Retrace High",
                        DataName = "retraceHigh",
                        LineType = "dash",
                        DefaultColor = ChartColors.ThresholdGrayTransparent
                    },
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% CLOSE) Retrace Low",
                        DataName = "retraceLow",
                        LineType = "dash",
                        DefaultColor = ChartColors.ThresholdGrayTransparent
                    }
                ]
            },

            new ChartListing {
                Name = "Zig Zag (high/low)",
                Uiid = "ZIGZAG-HL",
                LegendTemplate = "ZIGZAG([P1]% HIGH/LOW)",
                Endpoint = $"{baseUrl}/ZIGZAG-HIGHLOW/",
                Results = [
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% HIGH/LOW)",
                        DataName = "zigZag",
                        LineType = "solid",
                        DefaultColor = ChartColors.StandardBlue
                    },
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% HIGH/LOW) Retrace High",
                        DataName = "retraceHigh",
                        LineType = "dash",
                        DefaultColor = ChartColors.ThresholdGrayTransparent
                    },
                    new() {
                        TooltipTemplate = "ZIGZAG([P1]% HIGH/LOW) Retrace Low",
                        DataName = "retraceLow",
                        LineType = "dash",
                        DefaultColor = ChartColors.ThresholdGrayTransparent
                    }
                ]
            },
        ];
}
