using OsqpNet;
using OsqpNet.Modelling;
using OsqpNet.Native;

namespace QuantStat.Core.PortfolioOptimization.Services;

internal sealed class OsqpPortfolioSolver : IDisposable
{
    private readonly int _assetCount;
    private readonly bool _hasTargetReturn;
    private readonly double[] _expectedReturns;
    private readonly double[] _minimumWeights;
    private readonly double[] _maximumWeights;
    private readonly double[] _q;
    private readonly double[] _lowerBounds;
    private readonly double[] _upperBounds;

    private readonly CscMatrix _p;
    private readonly CscMatrix _a;
    private readonly OsqpSolver _solver;

    private double[]? _previousPrimal;
    private double[]? _previousDual;

    public OsqpPortfolioSolver(
        double[,] covariance,
        double[] expectedReturns,
        double[] minimumWeights,
        double[] maximumWeights,
        bool hasTargetReturn)
    {
        ArgumentNullException.ThrowIfNull(covariance);
        ArgumentNullException.ThrowIfNull(expectedReturns);
        ArgumentNullException.ThrowIfNull(minimumWeights);
        ArgumentNullException.ThrowIfNull(maximumWeights);

        _assetCount = expectedReturns.Length;
        _hasTargetReturn = hasTargetReturn;

        if (_assetCount < 2 ||
            covariance.GetLength(0) != _assetCount ||
            covariance.GetLength(1) != _assetCount ||
            minimumWeights.Length != _assetCount ||
            maximumWeights.Length != _assetCount)
        {
            throw new ArgumentException("Optimization dimensions are invalid.");
        }

        _expectedReturns = (double[])expectedReturns.Clone();
        _minimumWeights = (double[])minimumWeights.Clone();
        _maximumWeights = (double[])maximumWeights.Clone();

        ValidateInputs(covariance);

        int constraintRows = 1 + (hasTargetReturn ? 1 : 0) + _assetCount;

        _q = new double[_assetCount];
        _lowerBounds = new double[constraintRows];
        _upperBounds = new double[constraintRows];

        int boundRowStart = hasTargetReturn ? 2 : 1;

        _lowerBounds[0] = 1.0;
        _upperBounds[0] = 1.0;

        for (int i = 0; i < _assetCount; i++)
        {
            _lowerBounds[boundRowStart + i] = _minimumWeights[i];
            _upperBounds[boundRowStart + i] = _maximumWeights[i];
        }

        // P = 2 * covariance, stored in upper-triangular CSC format.
        var pValues = new List<double>();
        var pRowIndices = new List<long>();
        var pColumnPointers = new long[_assetCount + 1];

        for (int column = 0; column < _assetCount; column++)
        {
            for (int row = 0; row <= column; row++)
            {
                pValues.Add(2.0 * covariance[row, column]);
                pRowIndices.Add(row);
            }

            pColumnPointers[column + 1] = pValues.Count;
        }

        _p = new CscMatrix(
            _assetCount,
            _assetCount,
            pValues.ToArray(),
            pRowIndices.ToArray(),
            pColumnPointers);

        // A contains:
        // 1. Fully-invested constraint.
        // 2. Optional target-return constraint.
        // 3. Individual asset weight bounds.
        var aValues = new List<double>();
        var aRowIndices = new List<long>();
        var aColumnPointers = new long[_assetCount + 1];

        for (int column = 0; column < _assetCount; column++)
        {
            aValues.Add(1.0);
            aRowIndices.Add(0);

            if (hasTargetReturn)
            {
                aValues.Add(_expectedReturns[column]);
                aRowIndices.Add(1);
            }

            aValues.Add(1.0);
            aRowIndices.Add(boundRowStart + column);

            aColumnPointers[column + 1] = aValues.Count;
        }

        _a = new CscMatrix(
            constraintRows,
            _assetCount,
            aValues.ToArray(),
            aRowIndices.ToArray(),
            aColumnPointers);

        // Obtain initialized OSQP defaults from the modelling wrapper.
        using var defaultsModel = new Model();

        var settings = defaultsModel.Settings;
        settings.Verbose = 0;
        settings.WarmStarting = 1;
        settings.Polishing = 1;
        settings.AdaptiveRho = 1;
        settings.Scaling = 20;
        settings.MaxIter = 20_000;
        settings.EpsAbs = 1e-8;
        settings.EpsRel = 1e-8;

        _solver = new OsqpSolver(
            _p,
            _q,
            _a,
            _lowerBounds,
            _upperBounds,
            settings);
    }

    public double[] Solve(double? targetReturn = null)
    {
        if (_hasTargetReturn != targetReturn.HasValue)
        {
            throw new ArgumentException(
                "Target return configuration does not match the solver.");
        }

        if (targetReturn.HasValue)
        {
            if (!double.IsFinite(targetReturn.Value))
                throw new ArgumentOutOfRangeException(nameof(targetReturn));

            _lowerBounds[1] = targetReturn.Value;
            _upperBounds[1] = targetReturn.Value;
        }

        if (_previousPrimal is not null && _previousDual is not null)
        {
            _solver.WarmStart(_previousPrimal, _previousDual);
        }

        _solver.UpdateData(_q, _lowerBounds, _upperBounds);

        OsqpStatus status = _solver.Solve();

        if (status != OsqpStatus.Solved &&
            status != OsqpStatus.SolvedInaccurate)
        {
            throw new InvalidOperationException(
                $"Portfolio optimization failed. OSQP status: {status}. Target return: {targetReturn?.ToString("P10") ?? "none"}.");
        }

        double[] weights = _solver.GetPrimalSolution();

        if (weights.Length != _assetCount ||
            weights.Any(x => !double.IsFinite(x)))
        {
            throw new InvalidOperationException(
                "OSQP returned invalid portfolio weights.");
        }

        ValidateSolution(weights, targetReturn);

        _previousPrimal = weights;
        _previousDual = _solver.GetDualSolution();

        return weights;
    }

    private void ValidateInputs(double[,] covariance)
    {
        double minimumSum = 0;
        double maximumSum = 0;

        for (int i = 0; i < _assetCount; i++)
        {
            if (!double.IsFinite(_expectedReturns[i]) ||
                !double.IsFinite(_minimumWeights[i]) ||
                !double.IsFinite(_maximumWeights[i]) ||
                _minimumWeights[i] < 0 ||
                _maximumWeights[i] > 1 ||
                _minimumWeights[i] > _maximumWeights[i])
            {
                throw new ArgumentException(
                    "Expected returns or weight constraints are invalid.");
            }

            minimumSum += _minimumWeights[i];
            maximumSum += _maximumWeights[i];

            for (int j = 0; j < _assetCount; j++)
            {
                if (!double.IsFinite(covariance[i, j]) ||
                    Math.Abs(covariance[i, j] - covariance[j, i]) > 1e-10)
                {
                    throw new ArgumentException(
                        "Covariance matrix must contain finite symmetric values.");
                }
            }
        }

        if (minimumSum > 1.0 + 1e-10 ||
            maximumSum < 1.0 - 1e-10)
        {
            throw new ArgumentException("Weight constraints are infeasible.");
        }
    }

    private void ValidateSolution(
        double[] weights,
        double? targetReturn)
    {
        double sum = 0;
        double achievedReturn = 0;

        for (int i = 0; i < _assetCount; i++)
        {
            double weight = weights[i];

            if (weight < _minimumWeights[i] - 1e-6 ||
                weight > _maximumWeights[i] + 1e-6)
            {
                throw new InvalidOperationException(
                    "OSQP returned weights outside the specified bounds.");
            }

            sum += weight;
            achievedReturn += weight * _expectedReturns[i];
        }

        if (Math.Abs(sum - 1.0) > 1e-6)
        {
            throw new InvalidOperationException(
                "OSQP returned a portfolio that is not fully invested.");
        }

        if (targetReturn.HasValue &&
            Math.Abs(achievedReturn - targetReturn.Value) > 1e-6)
        {
            throw new InvalidOperationException(
                "OSQP did not satisfy the target-return constraint.");
        }
    }

    public void Dispose()
    {
        _solver.Dispose();
        _a.Dispose();
        _p.Dispose();
    }
}


